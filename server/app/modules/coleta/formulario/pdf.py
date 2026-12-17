"""Geração do PDF de uma versão de formulário (em branco).

O documento reproduz a estrutura que o aplicativo usa em campo: seções, perguntas na
ordem, tipo de resposta, obrigatoriedade, opções, linhas de grade e as regras de
exibição condicional. Serve para revisão e para impressão; não contém respostas.
"""

from datetime import datetime
from io import BytesIO
from typing import Any
from xml.sax.saxutils import escape
from zoneinfo import ZoneInfo

from reportlab.lib import colors
from reportlab.lib.enums import TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import (
    KeepTogether,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

from .estrutura import TIPOS_ESCOLHA, TipoAcaoCondicao, TipoPergunta, perguntas_da_estrutura
from .model import ColetaFormularioVersao

FUSO = ZoneInfo("America/Sao_Paulo")
LARGURA_UTIL = A4[0] - 30 * mm
COR_PRIMARIA = colors.HexColor("#1f4e3d")
COR_SUAVE = colors.HexColor("#eef3f0")

# As fontes padrão do PDF (Helvetica) não têm ☐/◯: marcas em texto simples.
MARCA_UNICA = "(&nbsp;&nbsp;)"
MARCA_MULTIPLA = "[&nbsp;&nbsp;]"

ROTULOS_TIPO = {
    TipoPergunta.TEXTO: "Texto curto",
    TipoPergunta.TEXTO_LONGO: "Texto longo",
    TipoPergunta.NUMERO: "Número",
    TipoPergunta.INTEIRO: "Número inteiro",
    TipoPergunta.DATA: "Data",
    TipoPergunta.HORA: "Hora",
    TipoPergunta.DATA_HORA: "Data e hora",
    TipoPergunta.BOOLEANO: "Sim/Não",
    TipoPergunta.SELECAO_UNICA: "Seleção única",
    TipoPergunta.SELECAO_MULTIPLA: "Seleção múltipla",
    TipoPergunta.MATRIZ: "Grade",
    TipoPergunta.FOTO: "Foto",
    TipoPergunta.AUDIO: "Áudio",
    TipoPergunta.VIDEO: "Vídeo",
    TipoPergunta.GPS: "Localização GPS",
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

# Espaço em branco (altura) para resposta escrita à mão.
ALTURA_RESPOSTA = {
    TipoPergunta.TEXTO_LONGO: 22 * mm,
    TipoPergunta.FOTO: 12 * mm,
    TipoPergunta.AUDIO: 8 * mm,
    TipoPergunta.VIDEO: 8 * mm,
}


# ============================================================
# ESTILOS
# ============================================================


def _estilos() -> dict[str, ParagraphStyle]:
    base = getSampleStyleSheet()
    return {
        "titulo": ParagraphStyle(
            "titulo",
            parent=base["Title"],
            fontSize=15,
            leading=19,
            textColor=COR_PRIMARIA,
            alignment=TA_LEFT,
            spaceAfter=2 * mm,
        ),
        "subtitulo": ParagraphStyle(
            "subtitulo", parent=base["Normal"], fontSize=9, textColor=colors.grey
        ),
        "secao": ParagraphStyle(
            "secao",
            parent=base["Heading2"],
            fontSize=11.5,
            leading=14,
            textColor=COR_PRIMARIA,
            spaceBefore=5 * mm,
            spaceAfter=2 * mm,
        ),
        "secao_desc": ParagraphStyle(
            "secao_desc",
            parent=base["Normal"],
            fontSize=8.5,
            textColor=colors.grey,
            spaceAfter=2 * mm,
        ),
        "pergunta": ParagraphStyle(
            "pergunta",
            parent=base["Normal"],
            fontSize=9.5,
            leading=12,
            fontName="Helvetica-Bold",
        ),
        "meta": ParagraphStyle(
            "meta", parent=base["Normal"], fontSize=7.5, leading=9.5, textColor=colors.grey
        ),
        "texto": ParagraphStyle("texto", parent=base["Normal"], fontSize=9, leading=12),
        "condicao": ParagraphStyle(
            "condicao",
            parent=base["Normal"],
            fontSize=8,
            leading=10,
            textColor=colors.HexColor("#8a5a00"),
            fontName="Helvetica-Oblique",
        ),
        "rotulo": ParagraphStyle(
            "rotulo", parent=base["Normal"], fontSize=8, textColor=colors.grey
        ),
        "valor": ParagraphStyle("valor", parent=base["Normal"], fontSize=9.5),
    }


# ============================================================
# AUXILIARES
# ============================================================


def _data_hora(valor: datetime | None) -> str:
    if valor is None:
        return "—"
    return valor.astimezone(FUSO).strftime("%d/%m/%Y %H:%M")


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


def _metadados(pergunta: dict) -> str:
    tipo = pergunta.get("tipo")
    itens = [ROTULOS_TIPO.get(tipo, str(tipo))]

    if tipo == TipoPergunta.SELECAO_MULTIPLA or (
        tipo == TipoPergunta.MATRIZ and pergunta.get("matriz_multipla")
    ):
        itens.append("marque uma ou mais")
    elif tipo in (TipoPergunta.SELECAO_UNICA, TipoPergunta.MATRIZ, TipoPergunta.BOOLEANO):
        itens.append("marque uma")

    if pergunta.get("unidade"):
        itens.append(f"unidade: {pergunta['unidade']}")
    minimo, maximo = pergunta.get("minimo"), pergunta.get("maximo")
    if minimo is not None and maximo is not None:
        itens.append(f"entre {_numero(minimo)} e {_numero(maximo)}")
    elif minimo is not None:
        itens.append(f"mínimo {_numero(minimo)}")
    elif maximo is not None:
        itens.append(f"máximo {_numero(maximo)}")
    if pergunta.get("mascara"):
        itens.append(f"formato: {pergunta['mascara']}")

    itens.append(f"código: {pergunta.get('codigo')}")
    return " · ".join(itens)


def _opcoes(pergunta: dict, estilos: dict) -> Table:
    marcador = (
        MARCA_MULTIPLA if pergunta.get("tipo") == TipoPergunta.SELECAO_MULTIPLA else MARCA_UNICA
    )
    linhas = []
    for opcao in pergunta.get("opcoes") or []:
        rotulo = escape(str(opcao.get("rotulo") or opcao.get("valor")))
        if opcao.get("permite_texto"):
            rotulo += " ______________________"
        linhas.append(
            [
                Paragraph(marcador, estilos["texto"]),
                Paragraph(rotulo, estilos["texto"]),
            ]
        )
    tabela = Table(linhas, colWidths=[6 * mm, LARGURA_UTIL - 6 * mm])
    tabela.setStyle(
        TableStyle(
            [
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("LEFTPADDING", (0, 0), (-1, -1), 0),
                ("TOPPADDING", (0, 0), (-1, -1), 0.5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 0.5),
            ]
        )
    )
    return tabela


def _matriz(pergunta: dict, estilos: dict) -> Table:
    colunas = [str(o.get("rotulo") or o.get("valor")) for o in pergunta.get("opcoes") or []]
    largura_item = LARGURA_UTIL * 0.4
    largura_coluna = (LARGURA_UTIL - largura_item) / max(len(colunas), 1)
    centro = ParagraphStyle("centro", parent=estilos["meta"], alignment=1)

    linhas = [
        [Paragraph("<b>Item</b>", estilos["texto"])]
        + [Paragraph(escape(c), centro) for c in colunas]
    ]
    marcador = MARCA_MULTIPLA if pergunta.get("matriz_multipla") else MARCA_UNICA
    for linha in pergunta.get("linhas") or []:
        linhas.append(
            [Paragraph(escape(str(linha.get("rotulo") or linha.get("codigo"))), estilos["texto"])]
            + [Paragraph(marcador, centro) for _ in colunas]
        )

    tabela = Table(linhas, colWidths=[largura_item] + [largura_coluna] * len(colunas))
    tabela.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), COR_SUAVE),
                ("GRID", (0, 0), (-1, -1), 0.3, colors.lightgrey),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("TOPPADDING", (0, 0), (-1, -1), 2),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 2),
            ]
        )
    )
    return tabela


def _espaco_resposta(pergunta: dict, estilos: dict) -> Table:
    tipo = pergunta.get("tipo")
    if tipo == TipoPergunta.GPS:
        conteudo = "Latitude: ____________________   Longitude: ____________________"
        altura = None
    elif tipo in (TipoPergunta.DATA, TipoPergunta.DATA_HORA, TipoPergunta.HORA):
        conteudo = {
            TipoPergunta.DATA: "____ / ____ / ________",
            TipoPergunta.HORA: "____ : ____",
            TipoPergunta.DATA_HORA: "____ / ____ / ________   ____ : ____",
        }[tipo]
        altura = None
    else:
        conteudo = pergunta.get("placeholder") or ""
        altura = ALTURA_RESPOSTA.get(tipo, 7 * mm)

    tabela = Table(
        [[Paragraph(escape(conteudo), estilos["meta"])]],
        colWidths=[LARGURA_UTIL],
        rowHeights=[altura] if altura else None,
    )
    tabela.setStyle(
        TableStyle(
            [
                ("BOX", (0, 0), (-1, -1), 0.4, colors.lightgrey),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("TOPPADDING", (0, 0), (-1, -1), 3),
            ]
        )
    )
    return tabela


# ============================================================
# DOCUMENTO
# ============================================================


def _cabecalho(versao: ColetaFormularioVersao, estilos: dict) -> list:
    formulario = versao.formulario
    estrutura = versao.DS_ESTRUTURA or {}

    campos = [
        ("Código", formulario.DS_CODIGO),
        ("Versão", f"v{versao.NU_VERSAO}"),
        ("Publicada em", _data_hora(versao.DT_PUBLICACAO)),
        ("Perguntas", str(len(perguntas_da_estrutura(estrutura)))),
    ]
    celulas = [
        [
            [Paragraph(rotulo, estilos["rotulo"]), Paragraph(escape(valor), estilos["valor"])]
            for rotulo, valor in campos
        ]
    ]
    tabela = Table(celulas, colWidths=[LARGURA_UTIL * f for f in (0.4, 0.15, 0.27, 0.18)])
    tabela.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), COR_SUAVE),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("TOPPADDING", (0, 0), (-1, -1), 4),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
            ]
        )
    )

    elementos = [Paragraph(escape(formulario.NO_FORMULARIO), estilos["titulo"])]
    categoria = formulario.DS_CATEGORIA or estrutura.get("categoria")
    if categoria:
        elementos.append(Paragraph(escape(categoria), estilos["subtitulo"]))
    descricao = formulario.DS_DESCRICAO or estrutura.get("descricao")
    if descricao:
        elementos += [Spacer(1, 2 * mm), Paragraph(escape(descricao), estilos["texto"])]
    elementos += [Spacer(1, 3 * mm), tabela]
    if versao.DS_NOTAS:
        elementos += [
            Spacer(1, 2 * mm),
            Paragraph(f"<b>Notas da versão:</b> {escape(versao.DS_NOTAS)}", estilos["meta"]),
        ]
    elementos.append(
        Paragraph(
            f"* Resposta obrigatória.   {MARCA_UNICA} marque uma opção.   "
            f"{MARCA_MULTIPLA} marque uma ou mais opções.",
            ParagraphStyle("legenda", parent=estilos["meta"], spaceBefore=2 * mm),
        )
    )
    return elementos


def _pergunta(
    pergunta: dict,
    condicoes: list[dict],
    perguntas: dict[str, dict],
    estilos: dict,
) -> KeepTogether:
    rotulo = escape(pergunta.get("rotulo") or pergunta["codigo"])
    obrigatoria = ' <font color="#b3261e">*</font>' if pergunta.get("obrigatorio") else ""
    bloco: list = [
        Paragraph(f"{rotulo}{obrigatoria}", estilos["pergunta"]),
        Paragraph(escape(_metadados(pergunta)), estilos["meta"]),
    ]

    for chave in ("descricao", "ajuda"):
        if pergunta.get(chave):
            bloco.append(Paragraph(escape(pergunta[chave]), estilos["meta"]))

    for frase in _texto_condicoes(pergunta["codigo"], condicoes, perguntas):
        bloco.append(Paragraph(escape(frase), estilos["condicao"]))

    bloco.append(Spacer(1, 1.5 * mm))

    tipo = pergunta.get("tipo")
    if tipo == TipoPergunta.MATRIZ:
        bloco.append(_matriz(pergunta, estilos))
    elif tipo in TIPOS_ESCOLHA:
        bloco.append(_opcoes(pergunta, estilos))
    elif tipo == TipoPergunta.BOOLEANO:
        bloco.append(Paragraph(f"{MARCA_UNICA} Sim      {MARCA_UNICA} Não", estilos["texto"]))
    else:
        bloco.append(_espaco_resposta(pergunta, estilos))

    bloco.append(Spacer(1, 4 * mm))
    return KeepTogether(bloco)


def gerar_pdf_formulario(versao: ColetaFormularioVersao) -> bytes:
    estilos = _estilos()
    estrutura = versao.DS_ESTRUTURA or {}
    condicoes = estrutura.get("condicoes") or []
    perguntas = {p["codigo"]: p for p in perguntas_da_estrutura(estrutura)}

    elementos = _cabecalho(versao, estilos)

    for secao in estrutura.get("secoes", []):
        itens = secao.get("perguntas", [])
        if not itens:
            continue

        elementos.append(Paragraph(escape(secao.get("titulo") or ""), estilos["secao"]))
        if secao.get("descricao"):
            elementos.append(Paragraph(escape(secao["descricao"]), estilos["secao_desc"]))

        for pergunta in itens:
            elementos.append(_pergunta(pergunta, condicoes, perguntas, estilos))

    buffer = BytesIO()
    codigo = versao.formulario.DS_CODIGO

    def rodape(canvas, documento) -> None:
        canvas.saveState()
        canvas.setFont("Helvetica", 7.5)
        canvas.setFillColor(colors.grey)
        canvas.drawString(
            15 * mm,
            10 * mm,
            f"Portal de Dados · {codigo} v{versao.NU_VERSAO} · hash {versao.DS_HASH[:12]}",
        )
        canvas.drawRightString(A4[0] - 15 * mm, 10 * mm, f"Página {documento.page}")
        canvas.restoreState()

    SimpleDocTemplate(
        buffer,
        pagesize=A4,
        leftMargin=15 * mm,
        rightMargin=15 * mm,
        topMargin=15 * mm,
        bottomMargin=18 * mm,
        title=f"{versao.formulario.NO_FORMULARIO} (v{versao.NU_VERSAO})",
        author="Portal de Dados",
    ).build(elementos, onFirstPage=rodape, onLaterPages=rodape)

    return buffer.getvalue()
