import logging
from datetime import datetime
from typing import Annotated
from urllib.parse import quote

from botocore.exceptions import BotoCoreError, ClientError
from fastapi import (
    APIRouter,
    Depends,
    File,
    Form,
    HTTPException,
    Query,
    Request,
    Response,
    UploadFile,
    status,
)
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.enums import TipoMidia
from app.core.storage import get_storage_service
from app.modules.autenticacao.dependency import get_current_user
from app.modules.coleta.autenticacao.dependency import DispositivoAtual
from app.modules.usuario.model import Usuario

from .model import ColetaAnexo
from .pdf import gerar_pdf_coleta
from .pdf_mapa import baixar_mapa
from .schema import (
    ColetaDetalheResponse,
    ColetaResponse,
    EnvioAnexoResponse,
    LoteColetaRequest,
    LoteColetaResponse,
    StatusSincronizacaoResponse,
)
from .service import ColetaService

logger = logging.getLogger(__name__)

router = APIRouter(
    prefix="/coleta",
    tags=["Coleta em Campo"],
)

DatabaseSession = Annotated[Session, Depends(get_db)]

UsuarioAtual = Annotated[
    Usuario,
    Depends(get_current_user),
]

# Fotos acima deste tamanho não são incorporadas ao PDF.
MAX_IMAGEM_PDF_BYTES = 15 * 1024 * 1024


# ============================================================
# SINCRONIZAÇÃO (APLICATIVO)
# ============================================================


@router.post("/sincronizacao/lote", response_model=LoteColetaResponse)
def receber_lote(
    payload: LoteColetaRequest,
    request: Request,
    db: DatabaseSession,
    contexto: DispositivoAtual,
):
    """Idempotente por DS_CLIENT_UUID. Cada registro volta com o próprio status."""
    ip = request.client.host if request.client else None
    return ColetaService.receber_lote(db=db, contexto=contexto, dados=payload, ip=ip)


@router.get("/sincronizacao/status", response_model=StatusSincronizacaoResponse)
def status_sincronizacao(
    db: DatabaseSession,
    contexto: DispositivoAtual,
    offset: int = Query(default=0, ge=0),
    limit: int = Query(default=100, ge=1, le=500),
    desde: Annotated[datetime | None, Query()] = None,
):
    return ColetaService.status_sincronizacao(
        db=db,
        contexto=contexto,
        offset=offset,
        limit=limit,
        desde=desde,
    )


@router.post(
    "/sincronizacao/coletas/{coleta_id}/anexos",
    response_model=EnvioAnexoResponse,
)
def enviar_anexo(
    coleta_id: int,
    response: Response,
    db: DatabaseSession,
    contexto: DispositivoAtual,
    arquivo: Annotated[UploadFile, File()],
    DS_CLIENT_UUID: Annotated[str, Form(min_length=8, max_length=64)],
    CO_TP_MIDIA: Annotated[TipoMidia, Form()] = TipoMidia.FOTO,
):
    """Falha no armazenamento responde 202: a coleta está salva e o arquivo deve ser reenviado."""
    try:
        resultado = ColetaService.enviar_anexo(
            db=db,
            contexto=contexto,
            coleta_id=coleta_id,
            arquivo=arquivo,
            client_uuid=DS_CLIENT_UUID,
            tipo=CO_TP_MIDIA,
        )
    finally:
        arquivo.file.close()

    if not resultado.ST_SUCESSO:
        response.status_code = status.HTTP_202_ACCEPTED
    return resultado


@router.delete(
    "/sincronizacao/coletas/{coleta_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def remover_coleta(
    coleta_id: int,
    db: DatabaseSession,
    contexto: DispositivoAtual,
) -> Response:
    ColetaService.remover_coleta_dispositivo(db=db, contexto=contexto, coleta_id=coleta_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# ============================================================
# PORTAL (SOMENTE LEITURA)
# ============================================================


@router.get("/coletas", response_model=list[ColetaResponse])
def get_all(
    db: DatabaseSession,
    usuario_atual: UsuarioAtual,
    offset: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=100),
    formulario: str | None = Query(default=None, max_length=60),
    usuario_id: int | None = Query(default=None, ge=1),
    dt_inicio: Annotated[datetime | None, Query()] = None,
    dt_fim: Annotated[datetime | None, Query()] = None,
):
    return ColetaService.get_all(
        db=db,
        usuario=usuario_atual,
        offset=offset,
        limit=limit,
        formulario=formulario,
        usuario_id=usuario_id,
        dt_inicio=dt_inicio,
        dt_fim=dt_fim,
    )


@router.get("/coletas/{coleta_id}", response_model=ColetaDetalheResponse)
def get_by_id(
    coleta_id: int,
    db: DatabaseSession,
    usuario_atual: UsuarioAtual,
):
    return ColetaService.get_by_id(db=db, usuario=usuario_atual, coleta_id=coleta_id)


def _carregar_imagem(anexo: ColetaAnexo) -> bytes | None:
    if not anexo.DS_OBJECT_KEY or (anexo.NU_TAMANHO_BYTES or 0) > MAX_IMAGEM_PDF_BYTES:
        return None
    try:
        resposta = get_storage_service().download_file(anexo.DS_OBJECT_KEY)
        return resposta["Body"].read()
    except (BotoCoreError, ClientError):
        logger.warning("Imagem %s indisponível para o PDF", anexo.DS_OBJECT_KEY)
        return None


@router.get("/coletas/{coleta_id}/pdf")
def baixar_pdf(
    coleta_id: int,
    db: DatabaseSession,
    usuario_atual: UsuarioAtual,
):
    coleta = ColetaService.get_coleta(db=db, usuario=usuario_atual, coleta_id=coleta_id)
    conteudo = gerar_pdf_coleta(coleta, _carregar_imagem, baixar_mapa)
    nome = f"coleta_{coleta.CO_SEQ_COLETA}_{coleta.DS_CODIGO_FORMULARIO}.pdf"

    return Response(
        content=conteudo,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f"attachment; filename*=UTF-8''{quote(nome)}",
            "X-Content-Type-Options": "nosniff",
        },
    )


@router.get("/anexos/{anexo_id}/arquivo")
def baixar_anexo(
    anexo_id: int,
    db: DatabaseSession,
    usuario_atual: UsuarioAtual,
):
    anexo = ColetaService.get_anexo(db=db, usuario=usuario_atual, anexo_id=anexo_id)

    try:
        resposta = get_storage_service().download_file(anexo.DS_OBJECT_KEY)
    except (BotoCoreError, ClientError) as exc:
        logger.exception("Falha ao ler o anexo %s", anexo.DS_OBJECT_KEY)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Não foi possível obter o arquivo.",
        ) from exc

    body = resposta["Body"]

    def stream():
        try:
            for bloco in body.iter_chunks(chunk_size=1024 * 1024):
                if bloco:
                    yield bloco
        finally:
            body.close()

    nome = anexo.NO_ARQUIVO or f"anexo_{anexo.CO_SEQ_COLETA_ANEXO}"
    return StreamingResponse(
        stream(),
        media_type=anexo.DS_CONTENT_TYPE or "application/octet-stream",
        headers={
            "Content-Disposition": f"inline; filename*=UTF-8''{quote(nome)}",
            "X-Content-Type-Options": "nosniff",
        },
    )
