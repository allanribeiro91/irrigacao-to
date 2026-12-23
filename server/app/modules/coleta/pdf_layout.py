"""Identidade visual dos PDFs do módulo de coleta.

Coleta preenchida e formulário em branco usam o mesmo papel timbrado, a mesma grade
de identificação e a mesma faixa de seção, nas cores do portal.
"""

import re
from collections.abc import Sequence
from datetime import UTC, datetime
from io import BytesIO
from typing import Any
from xml.sax.saxutils import escape
from zoneinfo import ZoneInfo

from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_RIGHT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.pdfbase.pdfmetrics import stringWidth
from reportlab.pdfgen.canvas import Canvas
from reportlab.platypus import Flowable, Paragraph, SimpleDocTemplate, Table, TableStyle

FUSO = ZoneInfo("America/Sao_Paulo")

MARGEM = 14 * mm
LARGURA_UTIL = A4[0] - 2 * MARGEM

COR_PRIMARIA = colors.HexColor("#0F33D5")
COR_TEXTO = colors.HexColor("#243047")
COR_SECUNDARIA = colors.HexColor("#526078")
COR_MUDA = colors.HexColor("#748198")
COR_BORDA = colors.HexColor("#DCE3EE")
COR_SUAVE = colors.HexColor("#F0F4FC")
COR_ALERTA = colors.HexColor("#8A5A00")

NORMAL = "Helvetica"
NEGRITO = "Helvetica-Bold"
ITALICO = "Helvetica-Oblique"


def _estilo(nome: str, tamanho: float, entrelinha: float, **extra: Any) -> ParagraphStyle:
    return ParagraphStyle(
        nome,
        **{
            "fontName": NORMAL,
            "fontSize": tamanho,
            "leading": entrelinha,
            "textColor": COR_TEXTO,
            **extra,
        },
    )


ESTILOS: dict[str, ParagraphStyle] = {
    "titulo": _estilo("titulo", 14, 17, fontName=NEGRITO),
    "descricao": _estilo("descricao", 8, 10.5, textColor=COR_SECUNDARIA),
    "rotulo": _estilo("rotulo", 6.3, 8, textColor=COR_MUDA),
    "valor": _estilo("valor", 8.5, 10.5, fontName=NEGRITO),
    "secao": _estilo("secao", 9, 11, fontName=NEGRITO, textColor=COR_PRIMARIA),
    "secao_info": _estilo("secao_info", 7, 11, textColor=COR_SECUNDARIA, alignment=TA_RIGHT),
    "nota": _estilo("nota", 7, 9, textColor=COR_MUDA),
    "nota_centro": _estilo("nota_centro", 7, 8.5, textColor=COR_SECUNDARIA, alignment=TA_CENTER),
    "condicao": _estilo("condicao", 7, 9, textColor=COR_ALERTA),
    "codigo": _estilo("codigo", 5.8, 10.5, textColor=COR_MUDA, alignment=TA_RIGHT),
    "pergunta": _estilo("pergunta", 8, 10, textColor=COR_SECUNDARIA),
    "resposta": _estilo("resposta", 8.5, 10.5),
    "vazio": _estilo("vazio", 8, 10, fontName=ITALICO, textColor=COR_MUDA),
    "enunciado": _estilo("enunciado", 8.8, 11, fontName=NEGRITO),
    "opcao": _estilo("opcao", 8.3, 10.3),
}


# ============================================================
# TEXTO
# ============================================================


def paragrafo(texto: Any, estilo: str) -> Paragraph:
    return Paragraph(escape(str(texto)).replace("\n", "<br/>"), ESTILOS[estilo])


def data_hora(valor: datetime | None) -> str:
    if valor is None:
        return "—"
    return valor.astimezone(FUSO).strftime("%d/%m/%Y %H:%M")


def sigla_formulario(nome: str) -> str | None:
    """Sigla do início do nome: "P1.2 — Validação..." vira "P1.2"."""
    achado = re.match(r"\s*([A-Z]\d+(?:\.\d+)*)\s*[-–—:·]", nome or "")
    return achado.group(1) if achado else None


def _cortar(texto: str, fonte: str, tamanho: float, largura: float) -> str:
    if stringWidth(texto, fonte, tamanho) <= largura:
        return texto
    while texto and stringWidth(f"{texto}…", fonte, tamanho) > largura:
        texto = texto[:-1]
    return f"{texto.rstrip()}…"


# ============================================================
# BLOCOS
# ============================================================


def grade_identificacao(
    campos: Sequence[tuple[str, str | Paragraph]],
    larguras: Sequence[float],
    largura_total: float = LARGURA_UTIL,
    altura_minima: float = 0,
) -> Table:
    """Quadro de identificação. As larguras são frações do total e definem as colunas.

    Com altura mínima, as linhas crescem por igual até alcançá-la.
    """
    colunas = len(larguras)
    celulas: list[list] = [
        [
            [
                paragrafo(rotulo.upper(), "rotulo"),
                valor if isinstance(valor, Paragraph) else paragrafo(valor, "valor"),
            ]
            for rotulo, valor in campos[i : i + colunas]
        ]
        for i in range(0, len(campos), colunas)
    ]
    celulas[-1] += [""] * (colunas - len(celulas[-1]))
    tabela = Table(celulas, colWidths=[largura_total * fracao for fracao in larguras])
    estilo = TableStyle(
        [
            ("BACKGROUND", (0, 0), (-1, -1), COR_SUAVE),
            ("BOX", (0, 0), (-1, -1), 0.5, COR_BORDA),
            ("INNERGRID", (0, 0), (-1, -1), 0.5, COR_BORDA),
            ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ("LEFTPADDING", (0, 0), (-1, -1), 6),
            ("RIGHTPADDING", (0, 0), (-1, -1), 4),
            ("TOPPADDING", (0, 0), (-1, -1), 3),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
        ]
    )
    tabela.setStyle(estilo)
    falta = altura_minima - tabela.wrap(largura_total, A4[1])[1]
    if falta > 0:
        folga = falta / len(celulas) / 2
        tabela.setStyle(
            TableStyle(
                [
                    ("TOPPADDING", (0, 0), (-1, -1), 3 + folga),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 4 + folga),
                ]
            )
        )
    return tabela


def faixa_secao(titulo: str, info: str) -> Table:
    """Faixa com o título da seção e, à direita, a contagem de perguntas."""
    largura_info = 38 * mm
    faixa = Table(
        [[paragrafo(titulo, "secao"), paragrafo(info, "secao_info")]],
        colWidths=[LARGURA_UTIL - largura_info, largura_info],
    )
    faixa.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), COR_SUAVE),
                ("LINEBEFORE", (0, 0), (0, -1), 2, COR_PRIMARIA),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("LEFTPADDING", (0, 0), (0, -1), 7),
                ("RIGHTPADDING", (0, 0), (-1, -1), 5),
                ("TOPPADDING", (0, 0), (0, -1), 3),
                ("TOPPADDING", (1, 0), (1, -1), 4.6),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 4.5),
            ]
        )
    )
    return faixa


class LinhasEscrita(Flowable):
    """Pautas para resposta à mão."""

    def __init__(self, linhas: int = 1, espaco: float = 6.5 * mm) -> None:
        super().__init__()
        self.linhas, self.espaco = linhas, espaco

    def wrap(self, largura: float, altura: float) -> tuple[float, float]:
        self.width, self.height = largura, self.linhas * self.espaco
        return self.width, self.height

    def draw(self) -> None:
        self.canv.setStrokeColor(COR_MUDA)
        self.canv.setLineWidth(0.4)
        for i in range(self.linhas):
            self.canv.line(0, i * self.espaco + 1, self.width, i * self.espaco + 1)


class Divisor(Flowable):
    """Fio entre perguntas."""

    def wrap(self, largura: float, altura: float) -> tuple[float, float]:
        self.width, self.height = largura, 7
        return self.width, self.height

    def draw(self) -> None:
        self.canv.setStrokeColor(COR_BORDA)
        self.canv.setLineWidth(0.4)
        self.canv.line(0, 3.5, self.width, 3.5)


def _desenhar_marca(canvas: Canvas, x: float, y: float, multipla: bool, lado: float = 7) -> None:
    """Quadrado (marque uma ou mais) ou círculo (marque uma), com base em y."""
    canvas.saveState()
    canvas.setStrokeColor(COR_SECUNDARIA)
    canvas.setLineWidth(0.7)
    if multipla:
        canvas.roundRect(x, y, lado, lado, 1)
    else:
        canvas.circle(x + lado / 2, y + lado / 2, lado / 2)
    canvas.restoreState()


class Marca(Flowable):
    """Marca centralizada, para as células das grades."""

    def __init__(self, multipla: bool) -> None:
        super().__init__()
        self.multipla = multipla

    def wrap(self, largura: float, altura: float) -> tuple[float, float]:
        self.width, self.height = largura, 8
        return self.width, self.height

    def draw(self) -> None:
        _desenhar_marca(self.canv, (self.width - 7) / 2, 0.5, self.multipla)


class GradeOpcoes(Flowable):
    """Opções lado a lado, em tantas colunas quantas couberem sem quebrar o texto.

    Opções com texto livre ficam por último, em linha própria, com pauta até a margem.
    """

    RECUO = 11
    FOLGA = 8
    ENTRE_LINHAS = 2.2

    def __init__(self, opcoes: Sequence[tuple[str, bool]], multipla: bool) -> None:
        super().__init__()
        self.simples = [rotulo for rotulo, livre in opcoes if not livre]
        self.livres = [rotulo for rotulo, livre in opcoes if livre]
        self.multipla = multipla

    @staticmethod
    def _largura_texto(rotulo: str) -> float:
        estilo = ESTILOS["opcao"]
        return stringWidth(rotulo, estilo.fontName, estilo.fontSize)

    def _colunas(self, largura: float) -> int:
        maior = max((self._largura_texto(r) for r in self.simples), default=0)
        cabem = int(largura // (maior + self.RECUO + self.FOLGA))
        return max(1, min(5, cabem, len(self.simples) or 1))

    def wrap(self, largura: float, altura: float) -> tuple[float, float]:
        colunas = self._colunas(largura)
        coluna = largura / colunas
        # (x, distância do topo, texto, início da pauta ou None)
        self.celulas: list[tuple[float, float, Paragraph, float | None]] = []
        y = 0.0
        for i in range(0, len(self.simples), colunas):
            linha = [paragrafo(rotulo, "opcao") for rotulo in self.simples[i : i + colunas]]
            alturas = [p.wrap(coluna - self.RECUO - 2, altura)[1] for p in linha]
            self.celulas += [(n * coluna, y, p, None) for n, p in enumerate(linha)]
            y += max(alturas) + self.ENTRE_LINHAS
        for rotulo in self.livres:
            p = paragrafo(rotulo, "opcao")
            p.wrap(largura - self.RECUO, altura)
            y += 2
            self.celulas.append((0, y, p, self.RECUO + self._largura_texto(rotulo) + 5))
            y += p.height + self.ENTRE_LINHAS
        self.width, self.height = largura, y
        return self.width, self.height

    def draw(self) -> None:
        for x, y, texto, pauta in self.celulas:
            topo = self.height - y
            _desenhar_marca(self.canv, x, topo - 9, self.multipla)
            texto.drawOn(self.canv, x + self.RECUO, topo - texto.height)
            if pauta is not None and pauta < self.width:
                self.canv.setStrokeColor(COR_MUDA)
                self.canv.setLineWidth(0.4)
                self.canv.line(pauta, topo - 10, self.width, topo - 10)


# ============================================================
# DOCUMENTO
# ============================================================


def montar_documento(
    elementos: list,
    *,
    tipo: str,
    referencia: str,
    rodape: str,
    titulo: str,
) -> bytes:
    """Monta o PDF com cabeçalho corrido e "Página X de Y" em todas as folhas.

    O rodapé registra a data e a hora da exportação (horário de Brasília).
    """
    exportado = f"Exportado em {data_hora(datetime.now(UTC))}"

    class CanvasNumerado(Canvas):
        # O total só é conhecido no fim: guarda as páginas e numera ao salvar.
        def __init__(self, *args: Any, **kwargs: Any) -> None:
            super().__init__(*args, **kwargs)
            self._paginas: list[dict] = []

        def showPage(self) -> None:  # noqa: N802 - nome definido pelo ReportLab
            self._paginas.append(dict(self.__dict__))
            self._startPage()

        def save(self) -> None:
            total = len(self._paginas)
            for pagina in self._paginas:
                self.__dict__.update(pagina)
                self._timbre(total)
                super().showPage()
            super().save()

        def _timbre(self, total: int) -> None:
            direita = A4[0] - MARGEM
            topo = A4[1] - 11 * mm

            self.setFillColor(COR_PRIMARIA)
            self.setFont(NEGRITO, 8.5)
            self.drawString(MARGEM, topo, "PDS Coleta")
            inicio = MARGEM + stringWidth("PDS Coleta", NEGRITO, 8.5) + 6
            self.setFillColor(COR_SECUNDARIA)
            self.setFont(NORMAL, 8)
            self.drawString(inicio, topo, tipo)
            livre = direita - inicio - stringWidth(tipo, NORMAL, 8) - 12
            self.setFillColor(COR_TEXTO)
            self.setFont(NEGRITO, 8)
            self.drawRightString(direita, topo, _cortar(referencia, NEGRITO, 8, livre))
            self.setStrokeColor(COR_PRIMARIA)
            self.setLineWidth(1)
            self.line(MARGEM, topo - 5, direita, topo - 5)

            base = 9 * mm
            self.setStrokeColor(COR_BORDA)
            self.setLineWidth(0.5)
            self.line(MARGEM, base + 9, direita, base + 9)
            self.setFillColor(COR_MUDA)
            self.setFont(NORMAL, 6.5)
            fim = f"{exportado} · Página {self._pageNumber} de {total}"
            livre = LARGURA_UTIL - stringWidth(fim, NORMAL, 6.5) - 12
            self.drawString(MARGEM, base, _cortar(rodape, NORMAL, 6.5, livre))
            self.drawRightString(direita, base, fim)

    buffer = BytesIO()
    SimpleDocTemplate(
        buffer,
        pagesize=A4,
        leftMargin=MARGEM - 6,  # o quadro do ReportLab tem 6 pt de recuo interno
        rightMargin=MARGEM - 6,
        topMargin=15 * mm,
        bottomMargin=12 * mm,
        title=titulo,
        author="Portal de Dados",
    ).build(elementos, canvasmaker=CanvasNumerado)
    return buffer.getvalue()
