"""Geração do PDF de uma coleta preenchida.

O documento segue a estrutura da versão do formulário usada em campo: seções, perguntas
e respostas legíveis (rótulos das opções, linhas de matriz, coordenadas). Perguntas
ocultas pelas regras condicionais não aparecem. Fotos concluídas são incorporadas.
"""

import logging
from collections.abc import Callable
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
    Image,
    KeepTogether,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

from app.core.enums import StatusAtivoInativoBloqueado, StatusEnvioAnexo, TipoMidia
from app.modules.coleta.formulario.estrutura import (
    TIPOS_ESCOLHA,
    TIPOS_MIDIA,
    TipoPergunta,
)
from app.modules.coleta.formulario.validador import avaliar_condicoes

from .model import Coleta, ColetaAnexo

logger = logging.getLogger(__name__)

FUSO = ZoneInfo("America/Sao_Paulo")
LARGURA_UTIL = A4[0] - 30 * mm
COR_PRIMARIA = colors.HexColor("#1f4e3d")
COR_SUAVE = colors.HexColor("#eef3f0")
VAZIO = "Não respondida"

CarregarArquivo = Callable[[ColetaAnexo], bytes | None]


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
            "subtitulo",
            parent=base["Normal"],
            fontSize=9,
            textColor=colors.grey,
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
            fontSize=9,
            leading=11.5,
            fontName="Helvetica-Bold",
        ),
        "resposta": ParagraphStyle(
            "resposta",
            parent=base["Normal"],
            fontSize=9.5,
            leading=12.5,
        ),
        "vazio": ParagraphStyle(
            "vazio",
            parent=base["Normal"],
            fontSize=9,
            textColor=colors.grey,
            fontName="Helvetica-Oblique",
        ),
        "rotulo": ParagraphStyle(
            "rotulo",
            parent=base["Normal"],
            fontSize=8,
            textColor=colors.grey,
        ),
        "valor": ParagraphStyle("valor", parent=base["Normal"], fontSize=9.5),
    }


# ============================================================
# FORMATAÇÃO DAS RESPOSTAS
# ============================================================


def _data_hora(valor: datetime | None) -> str:
    if valor is None:
        return "—"
    return valor.astimezone(FUSO).strftime("%d/%m/%Y %H:%M")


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
            return _data_hora(datetime.fromisoformat(valor.replace("Z", "+00:00")))
    except ValueError:
        pass
    return valor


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
        lat, lon = valor.get("latitude"), valor.get("longitude")
        precisao = valor.get("precisao_m") or valor.get("precisao") or valor.get("accuracy")
        texto = f"Lat {lat}, Lon {lon}"
        return f"{texto} (±{precisao} m)" if precisao else texto

    if isinstance(valor, list | dict):
        return ", ".join(str(v) for v in (valor if isinstance(valor, list) else valor.values()))

    return str(valor)


def _matriz(pergunta: dict, valor: dict, estilos: dict) -> Table:
    colunas = {o["valor"]: o["rotulo"] for o in pergunta.get("opcoes", [])}
    linhas = [
        [
            Paragraph("<b>Item</b>", estilos["resposta"]),
            Paragraph("<b>Resposta</b>", estilos["resposta"]),
        ]
    ]

    for linha in pergunta.get("linhas", []):
        resposta = valor.get(linha["codigo"])
        marcadas = resposta if isinstance(resposta, list) else [resposta]
        texto = "; ".join(colunas.get(m, str(m)) for m in marcadas if m is not None) or "—"
        linhas.append(
            [
                Paragraph(escape(linha["rotulo"]), estilos["resposta"]),
                Paragraph(escape(texto), estilos["resposta"]),
            ]
        )

    tabela = Table(linhas, colWidths=[LARGURA_UTIL * 0.55, LARGURA_UTIL * 0.45])
    tabela.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), COR_SUAVE),
                ("GRID", (0, 0), (-1, -1), 0.3, colors.lightgrey),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("TOPPADDING", (0, 0), (-1, -1), 2),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 2),
            ]
        )
    )
    return tabela


def _imagem(conteudo: bytes) -> Image | None:
    try:
        imagem = Image(BytesIO(conteudo))
    except Exception:  # noqa: BLE001 - arquivo corrompido não impede o PDF
        return None
    largura_max, altura_max = LARGURA_UTIL * 0.6, 90 * mm
    escala = min(largura_max / imagem.imageWidth, altura_max / imagem.imageHeight, 1)
    imagem.drawWidth = imagem.imageWidth * escala
    imagem.drawHeight = imagem.imageHeight * escala
    imagem.hAlign = "LEFT"
    return imagem


def _midia(
    valor: Any,
    anexos: dict[str, ColetaAnexo],
    carregar_arquivo: CarregarArquivo,
    estilos: dict,
) -> list:
    elementos: list = []
    for uuid in valor if isinstance(valor, list) else [valor]:
        anexo = anexos.get(uuid) if isinstance(uuid, str) else None
        if anexo is None:
            elementos.append(Paragraph("Anexo não recebido.", estilos["vazio"]))
            continue

        nome = escape(anexo.NO_ARQUIVO or anexo.DS_CLIENT_UUID)
        if anexo.CO_ST_ENVIO != StatusEnvioAnexo.CONCLUIDO:
            elementos.append(Paragraph(f"{nome} (arquivo pendente de envio)", estilos["vazio"]))
            continue

        if anexo.CO_TP_MIDIA == TipoMidia.FOTO:
            conteudo = carregar_arquivo(anexo)
            imagem = _imagem(conteudo) if conteudo else None
            if imagem is not None:
                elementos.append(imagem)
                continue

        elementos.append(Paragraph(f"Arquivo: {nome}", estilos["resposta"]))
    return elementos


# ============================================================
# DOCUMENTO
# ============================================================


def _cabecalho(coleta: Coleta, estilos: dict) -> list:
    estrutura = coleta.formulario_versao.DS_ESTRUTURA
    nome = coleta.formulario_versao.formulario.NO_FORMULARIO

    coordenadas = "—"
    if coleta.NU_LATITUDE is not None and coleta.NU_LONGITUDE is not None:
        coordenadas = f"{coleta.NU_LATITUDE:.6f}, {coleta.NU_LONGITUDE:.6f}"
        if coleta.NU_PRECISAO_GPS is not None:
            coordenadas += f" (±{coleta.NU_PRECISAO_GPS:.0f} m)"

    campos = [
        ("Coleta", f"#{coleta.CO_SEQ_COLETA}"),
        ("Formulário", f"{coleta.DS_CODIGO_FORMULARIO} · versão {coleta.NU_VERSAO_FORMULARIO}"),
        ("Coletor", coleta.usuario.no_nome if coleta.usuario else "—"),
        ("Dispositivo", coleta.DS_DISPOSITIVO),
        ("Data da coleta", _data_hora(coleta.DT_COLETA)),
        ("Sincronização", _data_hora(coleta.DT_SINCRONIZACAO)),
        ("Coordenadas", coordenadas),
        ("Identificador", coleta.DS_CLIENT_UUID),
    ]
    celulas = [
        [
            [Paragraph(rotulo, estilos["rotulo"]), Paragraph(escape(str(valor)), estilos["valor"])]
            for rotulo, valor in campos[i : i + 2]
        ]
        for i in range(0, len(campos), 2)
    ]
    tabela = Table(celulas, colWidths=[LARGURA_UTIL / 2] * 2)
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

    elementos = [Paragraph(escape(nome), estilos["titulo"])]
    if estrutura.get("categoria"):
        elementos.append(Paragraph(escape(estrutura["categoria"]), estilos["subtitulo"]))
    elementos += [Spacer(1, 3 * mm), tabela]
    return elementos


def gerar_pdf_coleta(coleta: Coleta, carregar_arquivo: CarregarArquivo) -> bytes:
    estilos = _estilos()
    estrutura = coleta.formulario_versao.DS_ESTRUTURA
    respostas = coleta.DS_RESPOSTAS or {}
    visibilidade = avaliar_condicoes(estrutura, respostas)
    anexos = {
        anexo.DS_CLIENT_UUID: anexo
        for anexo in coleta.anexos
        if anexo.ST_REGISTRO_ATIVO == StatusAtivoInativoBloqueado.ATIVO
    }

    elementos = _cabecalho(coleta, estilos)

    for secao in estrutura.get("secoes", []):
        visiveis = [
            p
            for p in secao.get("perguntas", [])
            if visibilidade.get(p["codigo"]) is None or visibilidade[p["codigo"]].visivel
        ]
        if not visiveis:
            continue

        elementos.append(Paragraph(escape(secao.get("titulo") or ""), estilos["secao"]))
        if secao.get("descricao"):
            elementos.append(Paragraph(escape(secao["descricao"]), estilos["secao_desc"]))

        for pergunta in visiveis:
            valor = respostas.get(pergunta["codigo"])
            bloco: list = [
                Paragraph(escape(pergunta.get("rotulo") or pergunta["codigo"]), estilos["pergunta"])
            ]

            if _vazio(valor):
                bloco.append(Paragraph(VAZIO, estilos["vazio"]))
            elif pergunta.get("tipo") == TipoPergunta.MATRIZ and isinstance(valor, dict):
                bloco.append(_matriz(pergunta, valor, estilos))
            elif pergunta.get("tipo") in TIPOS_MIDIA:
                bloco += _midia(valor, anexos, carregar_arquivo, estilos)
            else:
                texto = escape(formatar_resposta(pergunta, valor)).replace("\n", "<br/>")
                bloco.append(Paragraph(texto, estilos["resposta"]))

            bloco.append(Spacer(1, 2.5 * mm))
            elementos.append(KeepTogether(bloco))

    buffer = BytesIO()

    def rodape(canvas, documento) -> None:
        canvas.saveState()
        canvas.setFont("Helvetica", 7.5)
        canvas.setFillColor(colors.grey)
        canvas.drawString(
            15 * mm,
            10 * mm,
            f"Portal de Dados · Coleta #{coleta.CO_SEQ_COLETA} · hash da versão "
            f"{coleta.formulario_versao.DS_HASH[:12]}",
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
        title=f"Coleta {coleta.CO_SEQ_COLETA}",
        author="Portal de Dados",
    ).build(elementos, onFirstPage=rodape, onLaterPages=rodape)

    return buffer.getvalue()
