"""Geração do PDF de uma coleta preenchida.

O documento segue a estrutura da versão do formulário usada em campo: seções, perguntas
e respostas legíveis (rótulos das opções, linhas de matriz, coordenadas). Perguntas
ocultas pelas regras condicionais não aparecem. Fotos concluídas são incorporadas.
"""

from collections.abc import Callable
from datetime import datetime
from io import BytesIO
from typing import Any
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.units import mm
from reportlab.platypus import Image, Paragraph, Spacer, Table, TableStyle

from app.core.enums import StatusAtivoInativoBloqueado, StatusEnvioAnexo, TipoMidia
from app.modules.coleta.formulario.estrutura import (
    TIPOS_ESCOLHA,
    TIPOS_MIDIA,
    TipoPergunta,
)
from app.modules.coleta.formulario.validador import avaliar_condicoes

from .model import Coleta, ColetaAnexo
from .pdf_layout import (
    COR_BORDA,
    ESTILOS,
    LARGURA_UTIL,
    data_hora,
    faixa_secao,
    grade_identificacao,
    montar_documento,
    paragrafo,
    sigla_formulario,
)
from .pdf_mapa import QuadroMapa

VAZIO = "Não respondida"

LARGURA_PERGUNTA = LARGURA_UTIL * 0.47
LARGURA_RESPOSTA = LARGURA_UTIL - LARGURA_PERGUNTA
FOTOS_POR_LINHA = 3
LADO_MAPA = 40 * mm

CarregarArquivo = Callable[[ColetaAnexo], bytes | None]
CarregarMapa = Callable[[float, float], bytes | None]


# ============================================================
# FORMATAÇÃO DAS RESPOSTAS
# ============================================================


def _vazio(valor: Any) -> bool:
    if valor is None:
        return True
    if isinstance(valor, str):
        return not valor.strip()
    if isinstance(valor, list | dict):
        return len(valor) == 0
    return False


def _numero(valor: float | int) -> str:
    if isinstance(valor, float) and not valor.is_integer():
        return f"{valor:,.6f}".rstrip("0").replace(",", "X").replace(".", ",").replace("X", ".")
    return f"{int(valor):,}".replace(",", ".")


def _escolha(pergunta: dict, item: Any) -> str:
    opcoes = {o["valor"]: o["rotulo"] for o in pergunta.get("opcoes", [])}
    if isinstance(item, dict):
        rotulo = opcoes.get(item.get("valor"), str(item.get("valor")))
        texto = item.get("texto")
        return f"{rotulo}: {texto}" if texto else rotulo
    return opcoes.get(item, str(item))


def _temporal(tipo: str, valor: str) -> str:
    try:
        if tipo == TipoPergunta.DATA:
            return datetime.fromisoformat(valor).strftime("%d/%m/%Y")
        if tipo == TipoPergunta.DATA_HORA:
            return data_hora(datetime.fromisoformat(valor.replace("Z", "+00:00")))
    except ValueError:
        pass
    return valor


def _coordenadas(latitude: Any, longitude: Any, precisao: Any = None) -> str:
    try:
        texto = f"{float(latitude):.6f}, {float(longitude):.6f}"
        return f"{texto} (±{float(precisao):.0f} m)" if precisao else texto
    except (TypeError, ValueError):
        return f"{latitude}, {longitude}"


def formatar_resposta(pergunta: dict, valor: Any) -> str:
    """Texto legível de uma resposta (sem mídia)."""
    tipo = pergunta.get("tipo")
    unidade = pergunta.get("unidade")

    if tipo == TipoPergunta.BOOLEANO:
        return "Sim" if valor else "Não"

    if tipo in (TipoPergunta.NUMERO, TipoPergunta.INTEIRO) and isinstance(valor, int | float):
        texto = _numero(valor)
        return f"{texto} {unidade}" if unidade else texto

    if tipo in (TipoPergunta.DATA, TipoPergunta.HORA, TipoPergunta.DATA_HORA) and isinstance(
        valor, str
    ):
        return _temporal(tipo, valor)

    if tipo in TIPOS_ESCOLHA:
        itens = valor if isinstance(valor, list) else [valor]
        return "; ".join(_escolha(pergunta, item) for item in itens)

    if tipo == TipoPergunta.GPS and isinstance(valor, dict):
        precisao = valor.get("precisao_m") or valor.get("precisao") or valor.get("accuracy")
        return _coordenadas(valor.get("latitude"), valor.get("longitude"), precisao)

    if isinstance(valor, list | dict):
        return ", ".join(str(v) for v in (valor if isinstance(valor, list) else valor.values()))

    return str(valor)


# ============================================================
# CÉLULAS DE RESPOSTA
# ============================================================


def _matriz(pergunta: dict, valor: dict) -> Table | Paragraph:
    colunas = {o["valor"]: o["rotulo"] for o in pergunta.get("opcoes", [])}
    linhas = []
    for linha in pergunta.get("linhas", []):
        resposta = valor.get(linha["codigo"])
        marcadas = resposta if isinstance(resposta, list) else [resposta]
        texto = "; ".join(colunas.get(m, str(m)) for m in marcadas if m is not None) or "—"
        linhas.append([paragrafo(linha["rotulo"], "pergunta"), paragrafo(texto, "resposta")])
    if not linhas:
        return paragrafo(formatar_resposta({}, valor), "resposta")

    tabela = Table(linhas, colWidths=[LARGURA_RESPOSTA * 0.56, LARGURA_RESPOSTA * 0.44 - 8])
    tabela.setStyle(
        TableStyle(
            [
                ("LINEBELOW", (0, 0), (-1, -2), 0.3, COR_BORDA),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("LEFTPADDING", (0, 0), (-1, -1), 0),
                ("RIGHTPADDING", (0, 0), (-1, -1), 4),
                ("TOPPADDING", (0, 0), (-1, -1), 1),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 2),
            ]
        )
    )
    return tabela


def _imagem(conteudo: bytes) -> Image | None:
    try:
        imagem = Image(BytesIO(conteudo))
        largura_max, altura_max = LARGURA_UTIL / FOTOS_POR_LINHA - 10, 60 * mm
        escala = min(largura_max / imagem.imageWidth, altura_max / imagem.imageHeight, 1)
    except Exception:  # noqa: BLE001 - arquivo corrompido não impede o PDF
        return None
    imagem.drawWidth = imagem.imageWidth * escala
    imagem.drawHeight = imagem.imageHeight * escala
    imagem.hAlign = "LEFT"
    return imagem


def _midia(
    valor: Any,
    anexos: dict[str, ColetaAnexo],
    carregar_arquivo: CarregarArquivo,
) -> tuple[list[Paragraph], list[list]]:
    """Separa o que vira texto (áudio, vídeo, pendências) das fotos com legenda."""
    textos: list[Paragraph] = []
    fotos: list[list] = []
    for uuid in valor if isinstance(valor, list) else [valor]:
        anexo = anexos.get(uuid) if isinstance(uuid, str) else None
        if anexo is None:
            textos.append(paragrafo("Anexo não recebido", "vazio"))
            continue

        nome = anexo.NO_ARQUIVO or anexo.DS_CLIENT_UUID
        if anexo.CO_ST_ENVIO != StatusEnvioAnexo.CONCLUIDO:
            textos.append(paragrafo(f"{nome} (pendente de envio)", "vazio"))
            continue

        if anexo.CO_TP_MIDIA == TipoMidia.FOTO:
            conteudo = carregar_arquivo(anexo)
            imagem = _imagem(conteudo) if conteudo else None
            if imagem is not None:
                fotos.append([imagem, Spacer(1, 1 * mm), paragrafo(nome, "nota")])
                continue

        textos.append(paragrafo(nome, "resposta"))

    if fotos:
        total = f"{len(fotos)} foto" + ("s" if len(fotos) > 1 else "")
        textos.insert(0, paragrafo(total, "resposta"))
    return textos, fotos


def _fileiras_de_fotos(fotos: list[list]) -> list[Table]:
    """Uma tabela por fileira, para a quebra de página cair entre elas."""
    fileiras = []
    for i in range(0, len(fotos), FOTOS_POR_LINHA):
        celulas: list = fotos[i : i + FOTOS_POR_LINHA]
        celulas += [""] * (FOTOS_POR_LINHA - len(celulas))
        tabela = Table([celulas], colWidths=[(LARGURA_UTIL - 6) / FOTOS_POR_LINHA] * len(celulas))
        tabela.setStyle(
            TableStyle(
                [
                    ("VALIGN", (0, 0), (-1, -1), "TOP"),
                    ("LEFTPADDING", (0, 0), (-1, -1), 0),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 6),
                    ("TOPPADDING", (0, 0), (-1, -1), 1),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 2),
                ]
            )
        )
        fileiras.append(tabela)
    return fileiras


# ============================================================
# DOCUMENTO
# ============================================================


def _municipio(perguntas: list[dict], respostas: dict) -> str:
    """Município da coleta, quando o formulário pergunta por um."""
    for pergunta in perguntas:
        valor = respostas.get(pergunta["codigo"])
        if (
            "municipio" in pergunta["codigo"]
            and pergunta.get("tipo") == TipoPergunta.SELECAO_UNICA
            and not _vazio(valor)
        ):
            return formatar_resposta(pergunta, valor)
    return "—"


def _ponto(
    coleta: Coleta, perguntas: list[dict], respostas: dict
) -> tuple[float, float, Any] | None:
    """Local da coleta; sem ele, a primeira resposta de GPS do formulário."""
    if coleta.NU_LATITUDE is not None and coleta.NU_LONGITUDE is not None:
        return float(coleta.NU_LATITUDE), float(coleta.NU_LONGITUDE), coleta.NU_PRECISAO_GPS
    for pergunta in perguntas:
        valor = respostas.get(pergunta["codigo"])
        if pergunta.get("tipo") == TipoPergunta.GPS and isinstance(valor, dict):
            try:
                return float(valor["latitude"]), float(valor["longitude"]), valor.get("precisao_m")
            except (KeyError, TypeError, ValueError):
                continue
    return None


def _cabecalho(
    coleta: Coleta,
    perguntas: list[dict],
    respostas: dict,
    carregar_mapa: CarregarMapa | None,
) -> list:
    """Título e identificação, com o mapa quadrado à esquerda quando há localização."""
    ponto = _ponto(coleta, perguntas, respostas)
    coordenadas: str | Paragraph = "—"
    mapa = None
    if ponto:
        latitude, longitude, precisao = ponto
        endereco = f"https://www.google.com/maps?q={latitude},{longitude}"
        texto = _coordenadas(latitude, longitude, precisao)
        coordenadas = Paragraph(
            f'<link href="{escape(endereco)}" color="#0F33D5">{escape(texto)}</link>',
            ESTILOS["valor"],
        )
        mapa = carregar_mapa(latitude, longitude) if carregar_mapa else None

    respondidas = sum(not _vazio(respostas.get(p["codigo"])) for p in perguntas)
    coletor = ("Coletor", coleta.usuario.no_nome if coleta.usuario else "—")
    data = ("Data da coleta", data_hora(coleta.DT_COLETA))
    municipio = ("Município", _municipio(perguntas, respostas))
    total = ("Respostas", f"{respondidas} de {len(perguntas)}")
    dispositivo = ("Dispositivo", coleta.DS_DISPOSITIVO)
    sincronizada = ("Sincronizada em", data_hora(coleta.DT_SINCRONIZACAO))
    local = ("Coordenadas", coordenadas)
    formulario = ("Formulário", f"{coleta.DS_CODIGO_FORMULARIO} · v{coleta.NU_VERSAO_FORMULARIO}")
    titulo = paragrafo(coleta.formulario_versao.formulario.NO_FORMULARIO, "titulo")

    if mapa is None:
        campos = [coletor, data, municipio, total, dispositivo, sincronizada, local, formulario]
        return [
            titulo,
            Spacer(1, 2.5 * mm),
            grade_identificacao(campos, (0.24, 0.17, 0.29, 0.30)),
        ]

    # Mapa e tabela lado a lado, com a mesma altura.
    vao = 3 * mm
    largura = LARGURA_UTIL - LADO_MAPA - vao
    campos = [coletor, data, municipio, sincronizada, local, total, formulario, dispositivo]
    quadro = Table(
        [
            [
                QuadroMapa(mapa, ponto[0], LADO_MAPA),
                grade_identificacao(campos, (0.58, 0.42), largura, LADO_MAPA),
            ]
        ],
        colWidths=[LADO_MAPA + vao, largura],
    )
    quadro.setStyle(
        TableStyle(
            [
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("LEFTPADDING", (0, 0), (-1, -1), 0),
                ("RIGHTPADDING", (0, 0), (-1, -1), 0),
                ("TOPPADDING", (0, 0), (-1, -1), 0),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 0),
            ]
        )
    )
    return [titulo, Spacer(1, 2.5 * mm), quadro]


def _secao(
    secao: dict,
    perguntas: list[dict],
    respostas: dict,
    anexos: dict[str, ColetaAnexo],
    carregar_arquivo: CarregarArquivo,
) -> Table:
    respondidas = sum(not _vazio(respostas.get(p["codigo"])) for p in perguntas)
    contagem = f"{respondidas} de {len(perguntas)} respondidas"
    linhas: list[list] = [[faixa_secao(secao.get("titulo") or "", contagem), ""]]
    estilo: list[tuple] = [
        ("SPAN", (0, 0), (1, 0)),
        ("TOPPADDING", (0, 0), (-1, 0), 0),
        ("BOTTOMPADDING", (0, 0), (-1, 0), 0),
        ("VALIGN", (0, 1), (-1, -1), "TOP"),
        ("LINEBELOW", (0, 1), (-1, -1), 0.4, COR_BORDA),
        ("LEFTPADDING", (0, 0), (0, -1), 0),
        ("LEFTPADDING", (1, 0), (1, -1), 4),
        ("RIGHTPADDING", (0, 0), (-1, 0), 0),
        ("RIGHTPADDING", (0, 1), (-1, -1), 4),
        ("TOPPADDING", (0, 1), (-1, -1), 2),
        ("BOTTOMPADDING", (0, 1), (-1, -1), 2.8),
    ]

    def ocupar_linha(conteudo: Any) -> None:
        linhas.append([conteudo, ""])
        estilo.append(("SPAN", (0, len(linhas) - 1), (1, len(linhas) - 1)))

    if secao.get("descricao"):
        ocupar_linha(paragrafo(secao["descricao"], "nota"))

    # A faixa nunca fica sozinha no fim da página: segue com a primeira pergunta.
    estilo.append(("NOSPLIT", (0, 0), (-1, len(linhas))))

    for pergunta in perguntas:
        valor = respostas.get(pergunta["codigo"])
        fotos: list[list] = []

        if _vazio(valor):
            resposta: Any = paragrafo(VAZIO, "vazio")
        elif pergunta.get("tipo") == TipoPergunta.MATRIZ and isinstance(valor, dict):
            resposta = _matriz(pergunta, valor)
        elif pergunta.get("tipo") in TIPOS_MIDIA:
            resposta, fotos = _midia(valor, anexos, carregar_arquivo)
        else:
            resposta = paragrafo(formatar_resposta(pergunta, valor), "resposta")

        rotulo = pergunta.get("rotulo") or pergunta["codigo"]
        linhas.append([paragrafo(rotulo, "pergunta"), resposta])
        for fileira in _fileiras_de_fotos(fotos):
            anterior = len(linhas) - 1
            estilo.append(("LINEBELOW", (0, anterior), (-1, anterior), 0.4, colors.white))
            estilo.append(("NOSPLIT", (0, anterior), (-1, anterior + 1)))
            ocupar_linha(fileira)

    # splitInRow: um texto maior que a página inteira ainda precisa caber no documento.
    tabela = Table(
        linhas, colWidths=[LARGURA_PERGUNTA, LARGURA_RESPOSTA], repeatRows=1, splitInRow=1
    )
    tabela.setStyle(TableStyle(estilo))
    return tabela


def gerar_pdf_coleta(
    coleta: Coleta,
    carregar_arquivo: CarregarArquivo,
    carregar_mapa: CarregarMapa | None = None,
) -> bytes:
    estrutura = coleta.formulario_versao.DS_ESTRUTURA
    respostas = coleta.DS_RESPOSTAS or {}
    visibilidade = avaliar_condicoes(estrutura, respostas)
    anexos = {
        anexo.DS_CLIENT_UUID: anexo
        for anexo in coleta.anexos
        if anexo.ST_REGISTRO_ATIVO == StatusAtivoInativoBloqueado.ATIVO
    }

    secoes = []
    for secao in estrutura.get("secoes", []):
        visiveis = [
            p
            for p in secao.get("perguntas", [])
            if visibilidade.get(p["codigo"]) is None or visibilidade[p["codigo"]].visivel
        ]
        if visiveis:
            secoes.append((secao, visiveis))

    elementos = _cabecalho(
        coleta, [p for _, itens in secoes for p in itens], respostas, carregar_mapa
    )
    for secao, visiveis in secoes:
        elementos += [
            Spacer(1, 2.5 * mm),
            _secao(secao, visiveis, respostas, anexos, carregar_arquivo),
        ]

    sigla = sigla_formulario(coleta.formulario_versao.formulario.NO_FORMULARIO)
    numero = f"Coleta #{coleta.CO_SEQ_COLETA}"
    return montar_documento(
        elementos,
        tipo="Relatório de coleta",
        referencia=f"{sigla} · {numero}" if sigla else numero,
        rodape=(
            f"Portal de Dados · ID {coleta.DS_CLIENT_UUID} · "
            f"hash da versão {coleta.formulario_versao.DS_HASH[:12]}"
        ),
        titulo=f"Coleta {coleta.CO_SEQ_COLETA}",
    )
