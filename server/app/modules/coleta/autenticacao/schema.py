from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

from app.modules.autenticacao.schema import LoginRequest, UsuarioAutenticadoResponse
from app.modules.usuario.schema import UsuarioCreate

# ============================================================
# DISPOSITIVO
# ============================================================


class LocalizacaoRequest(BaseModel):
    """Posição do aparelho no momento do login ou da sincronização (GPS)."""

    NU_LATITUDE: float = Field(ge=-90, le=90)
    NU_LONGITUDE: float = Field(ge=-180, le=180)
    NU_PRECISAO_M: float | None = Field(default=None, ge=0, le=100000)
    DT_CAPTURA: datetime | None = None


class DispositivoRequest(BaseModel):
    DS_DISPOSITIVO: str = Field(
        min_length=6,
        max_length=120,
        description="Identificador gerado pelo aplicativo e persistido no aparelho.",
    )
    NO_DISPOSITIVO: str | None = Field(default=None, max_length=120)
    DS_PLATAFORMA: str | None = Field(
        default=None,
        max_length=30,
        description="android, ios ou outro.",
    )
    DS_VERSAO_APLICATIVO: str | None = Field(default=None, max_length=30)
    LOCALIZACAO: LocalizacaoRequest | None = Field(
        default=None,
        description="Opcional: ausente quando o coletor não libera o GPS.",
    )


# ============================================================
# ENTRADA
# ============================================================


class LoginDispositivoRequest(LoginRequest):
    """Mesmo login do portal (CPF e senha), acrescido do aparelho."""

    dispositivo: DispositivoRequest


class CadastroDispositivoRequest(UsuarioCreate):
    """Mesmo cadastro público do portal, acrescido do aparelho."""

    dispositivo: DispositivoRequest


class RefreshDispositivoRequest(BaseModel):
    refresh_token: str = Field(min_length=10)


class LogoutDispositivoRequest(BaseModel):
    todos_dispositivos: bool = False


# ============================================================
# SAÍDA
# ============================================================


class SessaoDispositivoResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    CO_SEQ_SESSAO_DISPOSITIVO: int
    DS_DISPOSITIVO: str
    NO_DISPOSITIVO: str | None = None
    DS_PLATAFORMA: str | None = None
    DS_VERSAO_APLICATIVO: str | None = None
    DT_EXPIRACAO: datetime
    DT_ULTIMO_ACESSO: datetime | None = None
    DT_ULTIMA_SINCRONIZACAO: datetime | None = None


class TokenDispositivoResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    expires_in: int
    refresh_expires_in: int
    usuario: UsuarioAutenticadoResponse
    sessao: SessaoDispositivoResponse


class DispositivoAutenticadoResponse(BaseModel):
    usuario: UsuarioAutenticadoResponse
    sessao: SessaoDispositivoResponse


class LogoutDispositivoResponse(BaseModel):
    sessoes_revogadas: int
