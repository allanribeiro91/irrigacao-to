from datetime import datetime
from typing import Literal

from pydantic import BaseModel

SituacaoDispositivo = Literal["CONECTADO", "ENCERRADO", "EXPIRADO"]


class FormularioNoAparelhoResponse(BaseModel):
    DS_CODIGO: str
    NO_FORMULARIO: str | None = None
    NU_VERSAO: int
    NU_VERSAO_VIGENTE: int | None = None
    ST_ATUALIZADO: bool
    DT_DOWNLOAD: datetime | None = None


class DispositivoMonitoradoResponse(BaseModel):
    CO_SEQ_SESSAO_DISPOSITIVO: int
    CO_USUARIO: int
    NO_USUARIO: str
    DS_EMAIL: str
    NO_TIPO_USUARIO: str
    DS_DISPOSITIVO: str
    NO_DISPOSITIVO: str | None = None
    DS_PLATAFORMA: str | None = None
    DS_VERSAO_APLICATIVO: str | None = None
    SITUACAO: SituacaoDispositivo
    DT_REGISTRO: datetime
    DT_ULTIMO_ACESSO: datetime | None = None
    DT_ULTIMA_SINCRONIZACAO: datetime | None = None
    DT_EXPIRACAO: datetime
    DT_REVOGACAO: datetime | None = None
    NU_COLETAS: int
    NU_LATITUDE: float | None = None
    NU_LONGITUDE: float | None = None
    NU_PRECISAO_M: float | None = None
    DT_LOCALIZACAO: datetime | None = None
    FORMULARIOS: list[FormularioNoAparelhoResponse] = []


class AcessoResponse(BaseModel):
    CO_SEQ_COLETA_ACESSO: int
    CO_USUARIO: int
    NO_USUARIO: str
    CO_SESSAO_DISPOSITIVO: int | None = None
    CO_TP_EVENTO: int
    NO_EVENTO: str
    DS_DISPOSITIVO: str | None = None
    NO_DISPOSITIVO: str | None = None
    DS_PLATAFORMA: str | None = None
    DS_VERSAO_APLICATIVO: str | None = None
    DS_IP: str | None = None
    DS_DETALHE: str | None = None
    DS_LOTE: str | None = None
    NU_RECEBIDOS: int | None = None
    NU_GRAVADOS: int | None = None
    NU_IGNORADOS: int | None = None
    NU_ERROS: int | None = None
    NU_LATITUDE: float | None = None
    NU_LONGITUDE: float | None = None
    NU_PRECISAO_M: float | None = None
    DT_LOCALIZACAO: datetime | None = None
    DT_REGISTRO: datetime
