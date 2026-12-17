from datetime import UTC, datetime
from typing import Annotated

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.modules.usuario.model import Usuario

from .model import SessaoDispositivo
from .service import ContextoDispositivo, sessao_esta_ativa
from .token import TIPO_ACCESS, decodificar_token

bearer_scheme = HTTPBearer(auto_error=False)


def _unauthorized(detail: str = "Credenciais inválidas") -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail=detail,
        headers={"WWW-Authenticate": "Bearer"},
    )


def get_dispositivo_atual(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer_scheme)],
    db: Annotated[Session, Depends(get_db)],
) -> ContextoDispositivo:
    """Autentica requisições do aplicativo: token de acesso válido e sessão do aparelho ativa."""
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise _unauthorized("Token de acesso não informado")

    try:
        payload = decodificar_token(credentials.credentials, TIPO_ACCESS)
        usuario_id = int(payload["sub"])
        sessao_id = int(payload["sid"])
    except jwt.ExpiredSignatureError as error:
        raise _unauthorized("Token de acesso expirado") from error
    except (jwt.InvalidTokenError, KeyError, TypeError, ValueError) as error:
        raise _unauthorized() from error

    sessao = db.scalar(
        select(SessaoDispositivo).where(SessaoDispositivo.CO_SEQ_SESSAO_DISPOSITIVO == sessao_id)
    )
    if not sessao_esta_ativa(sessao) or sessao.CO_USUARIO != usuario_id:
        raise _unauthorized("Sessão do dispositivo revogada ou expirada")

    usuario: Usuario = sessao.usuario
    if usuario.status.no_dominio != "Ativo":
        raise _unauthorized("Usuário sem acesso à aplicação")

    sessao.DT_ULTIMO_ACESSO = datetime.now(UTC)
    return ContextoDispositivo(usuario=usuario, sessao=sessao)


DispositivoAtual = Annotated[ContextoDispositivo, Depends(get_dispositivo_atual)]
