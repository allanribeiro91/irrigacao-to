from typing import Annotated, TypeVar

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
# CREATE
# ============================================================

@router.post(
    "",
    response_model=CatalogoDadoResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[ApenasAdministradorOuMaster],
)
def create(
    db: DatabaseSession,
    usuario_atual: UsuarioAtual,
    payload: Annotated[str, Form()],
    arquivo: ArquivoOpcional = None,
):
    dados = validar_payload(
        payload=payload,
        schema=CatalogoDadoCreate,
    )

    return CatalogoDadoService.create(
        db=db,
        dados=dados,
        usuario_id=usuario_atual.co_seq_usuario,
        arquivo=arquivo,
    )


# ============================================================
# UPDATE
# ============================================================
@router.put(
    "/{catalogo_id}",
    response_model=CatalogoDadoResponse,
    dependencies=[ApenasAdministradorOuMaster],
)
def update(
    catalogo_id: int,
    db: DatabaseSession,
    usuario_atual: UsuarioAtual,
    payload: Annotated[str, Form()],
    arquivo: ArquivoOpcional = None,
    remover_arquivo: Annotated[bool, Form()] = False,
):
    dados = validar_payload(
        payload=payload,
        schema=CatalogoDadoUpdate,
    )

    return CatalogoDadoService.update(
        db=db,
        catalogo_id=catalogo_id,
        dados=dados,
        usuario_id=usuario_atual.co_seq_usuario,
        arquivo=arquivo,
        remover_arquivo=remover_arquivo,
    )


# ============================================================
# DELETE
# ============================================================

@router.delete(
    "/{catalogo_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    dependencies=[ApenasAdministradorOuMaster],
)
def delete(
    catalogo_id: int,
    db: DatabaseSession,
    usuario_atual: UsuarioAtual,
) -> Response:

    CatalogoDadoService.delete(
        db=db,
        catalogo_id=catalogo_id,
        usuario_id=usuario_atual.co_seq_usuario,
    )

    return Response(
        status_code=status.HTTP_204_NO_CONTENT,
    )


# ============================================================
# GET ALL
# ============================================================

@router.get(
    "",
    response_model=list[CatalogoDadoResponse],
)
def get_all(
    db: DatabaseSession,
    usuario_atual: UsuarioAtual,
    offset: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=100),
):

    return CatalogoDadoService.get_all(
        db=db,
        offset=offset,
        limit=limit,
    )


# ============================================================
# GET BY ID
# ============================================================

@router.get(
    "/{catalogo_id}",
    response_model=CatalogoDadoResponse,
)
def get_by_id(
    catalogo_id: int,
    db: DatabaseSession,
    usuario_atual: UsuarioAtual,
):

    return CatalogoDadoService.get_by_id(
        db=db,
        catalogo_id=catalogo_id,
    )