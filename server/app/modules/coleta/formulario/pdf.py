"""Geração do PDF de uma versão de formulário (em branco).

O documento reproduz a estrutura que o aplicativo usa em campo: seções, perguntas na
ordem, obrigatoriedade, opções, linhas de grade e as regras de exibição condicional.
Serve para revisão e para impressão; não contém respostas.
"""

import re
from typing import Any
from xml.sax.saxutils import escape

from reportlab.lib.units import mm
from reportlab.platypus import Flowable, KeepTogether, Paragraph, Spacer, Table, TableStyle

from app.modules.coleta.pdf_layout import (
    COR_BORDA,
    COR_SUAVE,
    ESTILOS,
    LARGURA_UTIL,
    Divisor,
    GradeOpcoes,
    LinhasEscrita,
    Marca,
    data_hora,
    faixa_secao,
    grade_identificacao,
    montar_documento,
    paragrafo,
    sigla_formulario,
)

from .estrutura import (
    TIPOS_ESCOLHA,
    TIPOS_MIDIA,
    TipoAcaoCondicao,
    TipoPergunta,
    perguntas_da_estrutura,
)
from .model import ColetaFormularioVersao

LARGURA_CODIGO = 30 * mm
LARGURA_CAMPO = LARGURA_UTIL * 0.54

# Respostas curtas ficam ao lado do enunciado (pauta quando não há modelo).
CAMPOS_CURTOS = {
    TipoPergunta.TEXTO: None,
    TipoPergunta.NUMERO: None,
    TipoPergunta.INTEIRO: None,
    TipoPergunta.DATA: "____ / ____ / ________",
    TipoPergunta.HORA: "____ : ____",
    TipoPergunta.DATA_HORA: "____ / ____ / ________   ____ : ____",
    TipoPergunta.GPS: "Lat. ______________  Long. ______________",
}

ROTULOS_OPERADOR = {
    "IGUAL": "for",
    "DIFERENTE": "for diferente de",
    "MAIOR": "for maior que",
    "MAIOR_IGUAL": "for maior ou igual a",
    "MENOR": "for menor que",
    "MENOR_IGUAL": "for menor ou igual a",
    "CONTEM": "contiver",
    "NAO_CONTEM": "não contiver",
    "PREENCHIDO": "estiver preenchida",
    "NAO_PREENCHIDO": "não estiver preenchida",
}

ROTULOS_ACAO = {
    TipoAcaoCondicao.EXIBIR: "Exibida somente quando",
    TipoAcaoCondicao.OCULTAR: "Oculta quando",
    TipoAcaoCondicao.OBRIGAR: "Obrigatória quando",
}


# ============================================================
# AUXILIARES
# ============================================================


def _numero(valor: Any) -> str:
    if isinstance(valor, float) and valor.is_integer():
        valor = int(valor)
    return str(valor).replace(".", ",")


def _rotulo_valor(pergunta: dict | None, valor: Any) -> str:
    """Rótulo da opção correspondente ao valor da condição, quando houver."""
    if pergunta is None:
        return str(valor)
    if pergunta.get("tipo") == TipoPergunta.BOOLEANO:
        if str(valor).lower() in ("true", "1", "sim"):
            return "Sim"
        if str(valor).lower() in ("false", "0", "nao", "não"):
            return "Não"
    opcoes = {str(o.get("valor")): o.get("rotulo") for o in pergunta.get("opcoes") or []}
    return opcoes.get(str(valor), str(valor))


def _texto_condicoes(
    codigo: str,
    condicoes: list[dict],
    perguntas: dict[str, dict],
) -> list[str]:
    """Uma frase por ação. Dentro de um grupo vale E; entre grupos vale OU."""
    frases: list[str] = []
    for acao in TipoAcaoCondicao:
        grupos: dict[int, list[dict]] = {}
        for condicao in condicoes:
            if condicao.get("pergunta") == codigo and condicao.get("acao") == acao:
                grupos.setdefault(condicao.get("grupo", 1), []).append(condicao)
        if not grupos:
            continue

        partes = []
        for _, itens in sorted(grupos.items()):
            clausulas = []
            for item in itens:
                origem = perguntas.get(item.get("origem"))
                nome = (origem or {}).get("rotulo") or item.get("origem")
                operador = item.get("operador")
                texto = f"“{nome}” {ROTULOS_OPERADOR.get(operador, operador)}"
                if operador not in ("PREENCHIDO", "NAO_PREENCHIDO"):
                    texto += f" “{_rotulo_valor(origem, item.get('valor'))}”"
                clausulas.append(texto)
            partes.append(" e ".join(clausulas))

        frases.append(f"{ROTULOS_ACAO[acao]} {' ou '.join(partes)}.")
    return frases


def _numeracao(perguntas: dict[str, dict]) -> dict[str, dict]:
    """Troca o enunciado pela numeração ("B5") para citar perguntas nas condições.

    Mantém o enunciado quando não há numeração ou quando ela se repete.
    """
    numeros = {}
    for codigo, pergunta in perguntas.items():
        achado = re.match(r"([A-Z]?\d+(?:\.\w+)*)\.\s", pergunta.get("rotulo") or "")
        if achado:
            numeros[codigo] = achado.group(1)
    usados = list(numeros.values())
    return {
        codigo: {**p, "rotulo": numeros[codigo]}
        if codigo in numeros and usados.count(numeros[codigo]) == 1
        else p
        for codigo, p in perguntas.items()
    }


def _instrucoes(pergunta: dict) -> str:
    """Só o que muda o preenchimento: quantas marcar, unidade, limites e formato."""
    tipo = pergunta.get("tipo")
    itens = []
    if tipo == TipoPergunta.SELECAO_MULTIPLA:
        itens.append("marque uma ou mais")
    elif tipo == TipoPergunta.MATRIZ:
        multipla = pergunta.get("matriz_multipla")
        itens.append("marque uma ou mais por linha" if multipla else "marque uma por linha")
    unidade = pergunta.get("unidade")
    if unidade and f"({unidade})" not in (pergunta.get("rotulo") or ""):
        itens.append(f"em {unidade}")
    minimo, maximo = pergunta.get("minimo"), pergunta.get("maximo")
    if minimo is not None and maximo is not None:
        itens.append(f"entre {_numero(minimo)} e {_numero(maximo)}")
    elif minimo is not None:
        itens.append(f"mínimo {_numero(minimo)}")
    elif maximo is not None:
        itens.append(f"máximo {_numero(maximo)}")
    if pergunta.get("mascara"):
        itens.append(f"formato {pergunta['mascara']}")
    return ", ".join(itens)


def _matriz(pergunta: dict) -> Table:
    colunas = [str(o.get("rotulo") or o.get("valor")) for o in pergunta.get("opcoes") or []]
    largura_item = LARGURA_UTIL * 0.36
    largura_coluna = (LARGURA_UTIL - largura_item) / max(len(colunas), 1)
    multipla = bool(pergunta.get("matriz_multipla"))

    linhas: list[list] = [["", *(paragrafo(c, "nota_centro") for c in colunas)]]
    for linha in pergunta.get("linhas") or []:
        rotulo = str(linha.get("rotulo") or linha.get("codigo"))
        linhas.append([paragrafo(rotulo, "opcao"), *(Marca(multipla) for _ in colunas)])

    tabela = Table(linhas, colWidths=[largura_item] + [largura_coluna] * len(colunas), repeatRows=1)
    tabela.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), COR_SUAVE),
                ("LINEBELOW", (0, 0), (-1, -2), 0.4, COR_BORDA),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("LEFTPADDING", (0, 0), (-1, -1), 2),
                ("RIGHTPADDING", (0, 0), (-1, -1), 2),
                ("TOPPADDING", (0, 0), (-1, -1), 2),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
            ]
        )
    )
    return tabela


def _lado_a_lado(celulas: list, larguras: list[float], alinhamento: str) -> Table:
    tabela = Table([celulas], colWidths=larguras)
    tabela.setStyle(
        TableStyle(
            [
                ("VALIGN", (0, 0), (-1, -1), alinhamento),
                ("LEFTPADDING", (0, 0), (-1, -1), 0),
                ("RIGHTPADDING", (0, 0), (-2, -1), 6),
                ("RIGHTPADDING", (-1, 0), (-1, -1), 0),
                ("TOPPADDING", (0, 0), (-1, -1), 0),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 0),
            ]
        )
    )
    return tabela


# ============================================================
# DOCUMENTO
# ============================================================


def _cabecalho(versao: ColetaFormularioVersao, total: int) -> list:
    formulario = versao.formulario
    estrutura = versao.DS_ESTRUTURA or {}

    elementos: list = [paragrafo(formulario.NO_FORMULARIO, "titulo")]
    descricao = formulario.DS_DESCRICAO or estrutura.get("descricao")
    if descricao:
        elementos += [Spacer(1, 1 * mm), paragrafo(descricao, "descricao")]
    notas = f" Notas da versão: {escape(versao.DS_NOTAS)}." if versao.DS_NOTAS else ""
    elementos += [
        Spacer(1, 2.5 * mm),
        grade_identificacao(
            [
                ("Código", formulario.DS_CODIGO),
                ("Categoria", formulario.DS_CATEGORIA or estrutura.get("categoria") or "—"),
                ("Versão", f"v{versao.NU_VERSAO}"),
                ("Publicada em", data_hora(versao.DT_PUBLICACAO)),
                ("Perguntas", str(total)),
            ],
            (0.34, 0.2, 0.11, 0.21, 0.14),
        ),
        Spacer(1, 1.5 * mm),
        Paragraph(
            '<font color="#b3261e">*</font> Resposta obrigatória. '
            f"Círculo: marque uma opção. Quadrado: marque uma ou mais.{notas}",
            ESTILOS["nota"],
        ),
    ]
    return elementos


def _faixa(secao: dict, quantidade: int) -> list[Flowable]:
    info = f"{quantidade} pergunta" + ("s" if quantidade != 1 else "")
    faixa = faixa_secao(secao.get("titulo") or "", info)
    elementos: list[Flowable] = [Spacer(1, 3 * mm), faixa, Spacer(1, 1.2 * mm)]
    if secao.get("descricao"):
        elementos += [paragrafo(secao["descricao"], "nota"), Spacer(1, 1.2 * mm)]
    return elementos


def _pergunta(
    pergunta: dict,
    condicoes: list[dict],
    citadas: dict[str, dict],
) -> list[Flowable]:
    tipo = pergunta.get("tipo")
    rotulo = escape(pergunta.get("rotulo") or pergunta["codigo"])
    if pergunta.get("obrigatorio"):
        rotulo += ' <font color="#b3261e">*</font>'
    instrucoes = _instrucoes(pergunta)
    if instrucoes:
        texto = escape(f"({instrucoes})").replace(" ", "&nbsp;")
        rotulo += f' <font name="Helvetica" size="7" color="#748198">{texto}</font>'

    enunciado: list = [Paragraph(rotulo, ESTILOS["enunciado"])]
    for chave in ("descricao", "ajuda"):
        if pergunta.get(chave):
            enunciado.append(paragrafo(pergunta[chave], "nota"))
    for frase in _texto_condicoes(pergunta["codigo"], condicoes, citadas):
        enunciado.append(paragrafo(frase, "condicao"))

    codigo = paragrafo(pergunta["codigo"], "codigo")

    if tipo in CAMPOS_CURTOS:
        modelo = CAMPOS_CURTOS[tipo]
        campo = paragrafo(modelo, "opcao") if modelo else LinhasEscrita(1, 5 * mm)
        larguras = [LARGURA_UTIL - LARGURA_CAMPO, LARGURA_CAMPO - LARGURA_CODIGO, LARGURA_CODIGO]
        return [_lado_a_lado([enunciado, campo, codigo], larguras, "BOTTOM")]

    larguras = [LARGURA_UTIL - LARGURA_CODIGO, LARGURA_CODIGO]
    bloco: list[Flowable] = [
        _lado_a_lado([enunciado, codigo], larguras, "TOP"),
        Spacer(1, 1 * mm),
    ]
    if tipo == TipoPergunta.MATRIZ:
        bloco.append(_matriz(pergunta))
    elif tipo in TIPOS_ESCOLHA:
        opcoes = [
            (str(o.get("rotulo") or o.get("valor")), bool(o.get("permite_texto")))
            for o in pergunta.get("opcoes") or []
        ]
        bloco.append(GradeOpcoes(opcoes, tipo == TipoPergunta.SELECAO_MULTIPLA))
    elif tipo == TipoPergunta.BOOLEANO:
        bloco.append(GradeOpcoes([("Sim", False), ("Não", False)], False))
    elif tipo in TIPOS_MIDIA:
        bloco.append(GradeOpcoes([("Registrado no aplicativo. Identificação:", True)], True))
    else:
        bloco.append(LinhasEscrita(3))
    return bloco


def gerar_pdf_formulario(versao: ColetaFormularioVersao) -> bytes:
    estrutura = versao.DS_ESTRUTURA or {}
    condicoes = estrutura.get("condicoes") or []
    perguntas = {p["codigo"]: p for p in perguntas_da_estrutura(estrutura)}
    citadas = _numeracao(perguntas)

    elementos = _cabecalho(versao, len(perguntas))
    for secao in estrutura.get("secoes", []):
        itens = secao.get("perguntas", [])
        if not itens:
            continue
        # A faixa acompanha a primeira pergunta, para não ficar sozinha no fim da página.
        inicio = _faixa(secao, len(itens))
        for pergunta in itens:
            bloco = [*inicio, *_pergunta(pergunta, condicoes, citadas)]
            # A última pauta já separa da pergunta seguinte.
            pautado = isinstance(bloco[-1], LinhasEscrita)
            bloco.append(Spacer(1, 2 * mm) if pautado else Divisor())
            elementos.append(KeepTogether(bloco))
            inicio = []

    codigo = versao.formulario.DS_CODIGO
    nome = versao.formulario.NO_FORMULARIO
    return montar_documento(
        elementos,
        tipo="Formulário de campo",
        referencia=f"{sigla_formulario(nome) or codigo} · v{versao.NU_VERSAO}",
        rodape=f"Portal de Dados · {codigo} v{versao.NU_VERSAO} · hash {versao.DS_HASH[:12]}",
        titulo=f"{nome} (v{versao.NU_VERSAO})",
    )
