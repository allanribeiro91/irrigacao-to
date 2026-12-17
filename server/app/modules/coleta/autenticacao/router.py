from typing import Annotated

from fastapi import APIRouter, Depends, Request, status
from sqlalchemy.orm import Session

from app.core.database import get_db

from .dependency import DispositivoAtual
from .schema import (
    CadastroDispositivoRequest,
    DispositivoAutenticadoResponse,
    LoginDispositivoRequest,
    LogoutDispositivoRequest,
    LogoutDispositivoResponse,
    RefreshDispositivoRequest,
    SessaoDispositivoResponse,
    TokenDispositivoResponse,
)
from .service import cadastrar, login, logout, renovar, usuario_response

router = APIRouter(
    prefix="/coleta/auth",
    tags=["Coleta em Campo - Autenticação"],
)

DatabaseSession = Annotated[Session, Depends(get_db)]


def _ip(request: Request) -> str | None:
    return request.client.host if request.client else None


# ROTAS PÚBLICAS
@router.post("/login", response_model=TokenDispositivoResponse)
def login_route(payload: LoginDispositivoRequest, request: Request, db: DatabaseSession):
    return login(db, payload, _ip(request))


@router.post(
    "/cadastro",
    response_model=TokenDispositivoResponse,
    status_code=status.HTTP_201_CREATED,
)
def cadastro_route(payload: CadastroDispositivoRequest, request: Request, db: DatabaseSession):
    return cadastrar(db, payload, _ip(request))


@router.post("/refresh", response_model=TokenDispositivoResponse)
def refresh_route(payload: RefreshDispositivoRequest, request: Request, db: DatabaseSession):
    return renovar(db, payload.refresh_token, _ip(request))


# ROTAS PROTEGIDAS
@router.post("/logout", response_model=LogoutDispositivoResponse)
def logout_route(
    payload: LogoutDispositivoRequest,
    request: Request,
    contexto: DispositivoAtual,
    db: DatabaseSession,
):
    total = logout(db, contexto, payload.todos_dispositivos, _ip(request))
    return LogoutDispositivoResponse(sessoes_revogadas=total)


@router.get("/me", response_model=DispositivoAutenticadoResponse)
def me(contexto: DispositivoAtual, db: DatabaseSession):
    db.commit()
    return DispositivoAutenticadoResponse(
        usuario=usuario_response(contexto.usuario),
        sessao=SessaoDispositivoResponse.model_validate(contexto.sessao),
    )
