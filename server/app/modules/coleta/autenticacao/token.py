from datetime import UTC, datetime, timedelta
from uuid import uuid4

import jwt

from app.core.config import settings
from app.modules.usuario.model import Usuario

TIPO_ACCESS = "coleta_access"
TIPO_REFRESH = "coleta_refresh"

CLAIMS_OBRIGATORIAS = ["sub", "sid", "did", "jti", "type", "iat", "nbf", "exp", "iss", "aud"]


def _codificar(payload: dict, duracao: timedelta) -> tuple[str, datetime]:
    agora = datetime.now(UTC)
    expiracao = agora + duracao
    token = jwt.encode(
        {
            **payload,
            "jti": str(uuid4()),
            "iss": settings.jwt_issuer,
            "aud": settings.jwt_coleta_audience,
            "iat": agora,
            "nbf": agora,
            "exp": expiracao,
        },
        settings.jwt_secret_key,
        algorithm=settings.jwt_algorithm,
    )
    return token, expiracao


def criar_access_token(
    usuario: Usuario,
    sessao_id: int,
    dispositivo: str,
) -> tuple[str, int]:
    duracao = timedelta(minutes=settings.jwt_coleta_access_token_expire_minutes)
    token, _ = _codificar(
        {
            "sub": str(usuario.co_seq_usuario),
            "sid": sessao_id,
            "did": dispositivo,
            "co_tp_usuario": usuario.co_tp_usuario,
            "type": TIPO_ACCESS,
        },
        duracao,
    )
    return token, int(duracao.total_seconds())


def criar_refresh_token(
    usuario_id: int,
    sessao_id: int,
    dispositivo: str,
) -> tuple[str, datetime, int]:
    duracao = timedelta(days=settings.jwt_coleta_refresh_token_expire_days)
    token, expiracao = _codificar(
        {
            "sub": str(usuario_id),
            "sid": sessao_id,
            "did": dispositivo,
            "type": TIPO_REFRESH,
        },
        duracao,
    )
    return token, expiracao, int(duracao.total_seconds())


def decodificar_token(token: str, tipo_esperado: str) -> dict:
    payload = jwt.decode(
        token,
        settings.jwt_secret_key,
        algorithms=[settings.jwt_algorithm],
        audience=settings.jwt_coleta_audience,
        issuer=settings.jwt_issuer,
        options={"require": CLAIMS_OBRIGATORIAS},
    )
    if payload.get("type") != tipo_esperado:
        raise jwt.InvalidTokenError("Tipo de token inválido")
    return payload
