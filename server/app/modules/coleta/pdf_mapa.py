"""Mapa de localização dos PDFs de coleta.

Usa a mesma base do mapa do portal (OpenStreetMap). A imagem é um complemento: sem
internet, ou se o serviço falhar, o PDF sai sem o mapa.
"""

import logging
import math
from concurrent.futures import ThreadPoolExecutor
from functools import lru_cache
from io import BytesIO

import httpx
from PIL import Image
from reportlab.lib import colors
from reportlab.lib.utils import ImageReader
from reportlab.pdfbase.pdfmetrics import stringWidth
from reportlab.platypus import Flowable

from .pdf_layout import COR_BORDA, COR_PRIMARIA, COR_TEXTO, NEGRITO, NORMAL

logger = logging.getLogger(__name__)

URL_BLOCO = "https://tile.openstreetmap.org/{z}/{x}/{y}.png"
CREDITO = "© OpenStreetMap contributors"
AGENTE = "mapa-relatorio-coleta/1.0"

ZOOM = 13
LADO_BLOCO = 256
LADO_IMAGEM = 320
TEMPO_LIMITE = 3.0  # segundos por bloco
LATITUDE_MAXIMA = 85.0  # limite da projeção Web Mercator


def _posicao(latitude: float, longitude: float) -> tuple[float, float]:
    """Posição do ponto, em pixels, no mapa-múndi do nível de zoom usado."""
    mundo = LADO_BLOCO * 2**ZOOM
    x = (longitude + 180) / 360 * mundo
    y = (1 - math.asinh(math.tan(math.radians(latitude))) / math.pi) / 2 * mundo
    return x, y


@lru_cache(maxsize=128)
def _montar(latitude: float, longitude: float) -> bytes:
    """Junta os blocos em volta do ponto e recorta um quadrado centrado nele."""
    x, y = _posicao(latitude, longitude)
    esquerda, topo = round(x - LADO_IMAGEM / 2), round(y - LADO_IMAGEM / 2)
    colunas = range(esquerda // LADO_BLOCO, (esquerda + LADO_IMAGEM - 1) // LADO_BLOCO + 1)
    linhas = range(topo // LADO_BLOCO, (topo + LADO_IMAGEM - 1) // LADO_BLOCO + 1)
    blocos = [(coluna, linha) for linha in linhas for coluna in colunas]

    mapa = Image.new("RGB", (LADO_IMAGEM, LADO_IMAGEM), "white")
    with httpx.Client(timeout=TEMPO_LIMITE, headers={"User-Agent": AGENTE}) as cliente:

        def baixar(bloco: tuple[int, int]) -> bytes:
            coluna, linha = bloco
            url = URL_BLOCO.format(z=ZOOM, x=coluna % 2**ZOOM, y=linha)
            return cliente.get(url).raise_for_status().content

        executor = ThreadPoolExecutor(max_workers=4)
        try:
            for (coluna, linha), conteudo in zip(blocos, executor.map(baixar, blocos), strict=True):
                with Image.open(BytesIO(conteudo)) as bloco:
                    mapa.paste(
                        bloco.convert("RGB"),
                        (coluna * LADO_BLOCO - esquerda, linha * LADO_BLOCO - topo),
                    )
        finally:
            # Na primeira falha, desiste dos blocos que ainda estão na fila.
            executor.shutdown(cancel_futures=True)

    saida = BytesIO()
    mapa.save(saida, "PNG", optimize=True)
    return saida.getvalue()


def baixar_mapa(latitude: float, longitude: float) -> bytes | None:
    """PNG quadrado com o ponto no centro, ou None quando não dá para obter."""
    if abs(latitude) > LATITUDE_MAXIMA or abs(longitude) > 180:
        return None
    try:
        # Seis casas (cerca de 10 cm) bastam e evitam repetir downloads.
        return _montar(round(latitude, 6), round(longitude, 6))
    except (httpx.HTTPError, OSError) as exc:
        logger.warning("Mapa indisponível para o PDF da coleta: %s", type(exc).__name__)
        return None


class QuadroMapa(Flowable):
    """Mapa quadrado com marcador, barra de escala e crédito da fonte."""

    def __init__(self, conteudo: bytes, latitude: float, lado: float) -> None:
        super().__init__()
        self.imagem = ImageReader(BytesIO(conteudo))
        self.lado = lado
        metros_por_pixel = 40_075_016.686 * math.cos(math.radians(latitude)) / 2**ZOOM / LADO_BLOCO
        self.pontos_por_km = 1000 / metros_por_pixel * lado / LADO_IMAGEM

    def wrap(self, largura: float, altura: float) -> tuple[float, float]:
        self.width = self.height = self.lado
        return self.width, self.height

    def _etiqueta(self, x: float, y: float, largura: float, altura: float) -> None:
        self.canv.setFillColor(colors.Color(1, 1, 1, alpha=0.85))
        self.canv.rect(x, y, largura, altura, stroke=0, fill=1)

    def draw(self) -> None:
        canvas, lado, centro = self.canv, self.lado, self.lado / 2
        canvas.saveState()
        canvas.drawImage(self.imagem, 0, 0, lado, lado)

        # Marcador
        canvas.setFillColor(colors.Color(15 / 255, 51 / 255, 213 / 255, alpha=0.18))
        canvas.circle(centro, centro, 11, stroke=0, fill=1)
        canvas.setFillColor(COR_PRIMARIA)
        canvas.setStrokeColor(colors.white)
        canvas.setLineWidth(1.4)
        canvas.circle(centro, centro, 4.2, stroke=1, fill=1)

        # Escala
        self._etiqueta(4, 4, self.pontos_por_km + 8, 12)
        canvas.setFillColor(COR_TEXTO)
        canvas.setFont(NEGRITO, 5)
        canvas.drawCentredString(8 + self.pontos_por_km / 2, 10, "1 km")
        canvas.setStrokeColor(COR_TEXTO)
        canvas.setLineWidth(0.8)
        canvas.line(8, 7, 8 + self.pontos_por_km, 7)
        for x in (8, 8 + self.pontos_por_km):
            canvas.line(x, 6, x, 8.5)

        # Crédito (exigido pela licença dos dados)
        largura = stringWidth(CREDITO, NORMAL, 4.5) + 4
        self._etiqueta(lado - largura, 0, largura, 6.5)
        canvas.setFillColor(COR_TEXTO)
        canvas.setFont(NORMAL, 4.5)
        canvas.drawString(lado - largura + 2, 1.9, CREDITO)

        canvas.setStrokeColor(COR_BORDA)
        canvas.setLineWidth(0.7)
        canvas.rect(0, 0, lado, lado, stroke=1, fill=0)
        canvas.restoreState()
