from typing import Annotated, TypeVar
from urllib.parse import quote
from fastapi import (
    APIRouter,
    Depends,
    File,
    Form,
    HTTPException,
    Query,
    Response,
    UploadFile,
    status,
)
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, BeforeValidator, ValidationError
from sqlalchemy.orm import Session


from app.core.database import get_db
from app.modules.autenticacao.dependency import (
    get_current_user,
    requer_tipos_usuario,
)
from app.modules.usuario.model import Usuario

from .schema import (
    CatalogoDadoCreate,
    CatalogoDadoResponse,
    CatalogoDadoUpdate,
    CatalogoArquivoCreate,
    CatalogoArquivoUpdate,
    CatalogoArquivoResponse,
)
from .service import CatalogoDadoService


router = APIRouter(
    prefix="/catalogo-dados",
    tags=["Catálogo de Dados"],
)


DatabaseSession = Annotated[
    Session,
    Depends(get_db),
]

UsuarioAtual = Annotated[
    Usuario,
    Depends(get_current_user),
]

ApenasAdministradorOuMaster = Depends(
    requer_tipos_usuario(
        "Administrador",
        "Master",
    )
)

def normalizar_arquivo_opcional(value):
    if isinstance(value, str) and value == "":
        return None

    return value


ArquivoOpcional = Annotated[
    UploadFile | None,
    File(),
    BeforeValidator(normalizar_arquivo_opcional),
]

# ============================================================
# VALIDAÇÃO DO PAYLOAD
# ============================================================
SchemaType = TypeVar(
    "SchemaType",
    bound=BaseModel,
)


def validar_payload(
    payload: str,
    schema: type[SchemaType],
) -> SchemaType:

    try:
        return schema.model_validate_json(payload)

    except ValidationError as exc:
        erros = [
            {
                "loc": [
                    "body",
                    "payload",
                    *erro["loc"],
                ],
                "msg": erro["msg"],
                "type": erro["type"],
            }
            for erro in exc.errors()
        ]

        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=erros,
        ) from exc


# ============================================================
# CONJUNTOS DE DADOS — JSON
# ============================================================
@router.post("", response_model=CatalogoDadoResponse, status_code=201,
             dependencies=[ApenasAdministradorOuMaster])
def create(db: DatabaseSession, usuario_atual: UsuarioAtual, dados: CatalogoDadoCreate):
    return CatalogoDadoService.create(db, dados, usuario_atual.co_seq_usuario)


@router.get("", response_model=list[CatalogoDadoResponse])
def get_all(db: DatabaseSession, usuario_atual: UsuarioAtual,
            offset: int = Query(0, ge=0), limit: int = Query(50, ge=1, le=100)):
    return CatalogoDadoService.get_all(db, offset, limit)


@router.get("/{catalogo_id}", response_model=CatalogoDadoResponse)
def get_by_id(catalogo_id: int, db: DatabaseSession, usuario_atual: UsuarioAtual):
    return CatalogoDadoService.get_by_id(db, catalogo_id)


@router.put("/{catalogo_id}", response_model=CatalogoDadoResponse,
            dependencies=[ApenasAdministradorOuMaster])
def update(catalogo_id: int, db: DatabaseSession, usuario_atual: UsuarioAtual, dados: CatalogoDadoUpdate):
    return CatalogoDadoService.update(db, catalogo_id, dados, usuario_atual.co_seq_usuario)


@router.delete("/{catalogo_id}", status_code=204, dependencies=[ApenasAdministradorOuMaster])
def delete(catalogo_id: int, db: DatabaseSession, usuario_atual: UsuarioAtual):
    CatalogoDadoService.delete(db, catalogo_id, usuario_atual.co_seq_usuario)
    return Response(status_code=204)


# ============================================================
# ARQUIVOS — MULTIPART PARA GRAVAÇÃO
# ============================================================
@router.get("/{catalogo_id}/arquivos", response_model=list[CatalogoArquivoResponse])
def get_arquivos(catalogo_id: int, db: DatabaseSession, usuario_atual: UsuarioAtual):
    return CatalogoDadoService.get_arquivos(db, catalogo_id)


@router.get("/{catalogo_id}/arquivos/{arquivo_id}", response_model=CatalogoArquivoResponse)
def get_arquivo(catalogo_id: int, arquivo_id: int, db: DatabaseSession, usuario_atual: UsuarioAtual):
    return CatalogoDadoService.get_arquivo(db, catalogo_id, arquivo_id)

@router.get(
    "/{catalogo_id}/arquivos/{arquivo_id}/download",
    response_class=StreamingResponse,
    summary="Realizar download de arquivo",
)
def download_arquivo(
    catalogo_id: int,
    arquivo_id: int,
    db: DatabaseSession,
    usuario_atual: UsuarioAtual,
):
    arquivo = CatalogoDadoService.download_arquivo(
        db,
        catalogo_id,
        arquivo_id,
    )

    nome_arquivo = quote(
        arquivo["nome"],
        safe="",
    )

    return StreamingResponse(
        CatalogoDadoService.stream_arquivo(
            arquivo["body"],
        ),
        media_type=arquivo["content_type"],
        headers={
            "Content-Disposition": (
                f"attachment; filename*=UTF-8''{nome_arquivo}"
            ),
            "Content-Length": str(arquivo["tamanho"]),
            "Cache-Control": "private, no-store",
            "X-Content-Type-Options": "nosniff",
        },
    )

@router.post("/{catalogo_id}/arquivos", response_model=CatalogoArquivoResponse, status_code=201,
             dependencies=[ApenasAdministradorOuMaster])
def create_arquivo(catalogo_id: int, db: DatabaseSession, usuario_atual: UsuarioAtual,
                   payload: Annotated[str, Form()], arquivo: Annotated[UploadFile, File()]):
    dados = validar_payload(payload, CatalogoArquivoCreate)
    return CatalogoDadoService.create_arquivo(db, catalogo_id, dados, usuario_atual.co_seq_usuario, arquivo)


@router.put("/{catalogo_id}/arquivos/{arquivo_id}", response_model=CatalogoArquivoResponse,
            dependencies=[ApenasAdministradorOuMaster])
def update_arquivo(catalogo_id: int, arquivo_id: int, db: DatabaseSession, usuario_atual: UsuarioAtual,
                   payload: Annotated[str, Form()], arquivo: ArquivoOpcional = None):
    dados = validar_payload(payload, CatalogoArquivoUpdate)
    return CatalogoDadoService.update_arquivo(db, catalogo_id, arquivo_id, dados, usuario_atual.co_seq_usuario, arquivo)


@router.post("/{catalogo_id}/arquivos/{arquivo_id}/upload",
             response_model=CatalogoArquivoResponse,
             dependencies=[ApenasAdministradorOuMaster])
def publicar_arquivo(catalogo_id: int, arquivo_id: int, db: DatabaseSession,
                     usuario_atual: UsuarioAtual, arquivo: Annotated[UploadFile, File()]):
    return CatalogoDadoService.publicar_arquivo(
        db, catalogo_id, arquivo_id, usuario_atual.co_seq_usuario, arquivo,
    )


@router.delete("/{catalogo_id}/arquivos/{arquivo_id}", status_code=204,
               dependencies=[ApenasAdministradorOuMaster])
def delete_arquivo(catalogo_id: int, arquivo_id: int, db: DatabaseSession, usuario_atual: UsuarioAtual):
    CatalogoDadoService.delete_arquivo(db, catalogo_id, arquivo_id, usuario_atual.co_seq_usuario)
    return Response(status_code=204)
