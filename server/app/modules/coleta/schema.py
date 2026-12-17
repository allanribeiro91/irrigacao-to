from datetime import UTC, datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.core.config import settings
from app.core.enums import StatusSincronizacaoColeta, TipoMidia
from app.modules.coleta.autenticacao.schema import LocalizacaoRequest


def _normalizar_utc(valor: datetime | None) -> datetime | None:
    if valor is None:
        return None
    return valor.replace(tzinfo=UTC) if valor.tzinfo is None else valor.astimezone(UTC)


# ============================================================
# SINCRONIZAÇÃO (ENTRADA)
# ============================================================


class AnexoColetaRequest(BaseModel):
    """Metadado do anexo declarado no lote. O arquivo é enviado depois, em separado."""

    DS_CLIENT_UUID: str = Field(min_length=8, max_length=64)
    CO_TP_MIDIA: TipoMidia = TipoMidia.FOTO
    NO_ARQUIVO: str | None = Field(default=None, max_length=255)
    DS_CONTENT_TYPE: str | None = Field(default=None, max_length=255)
    NU_TAMANHO_BYTES: int | None = Field(default=None, ge=0)
    DS_CHECKSUM: str | None = Field(default=None, max_length=64)
    DT_COLETA: datetime | None = None

    _utc = field_validator("DT_COLETA")(_normalizar_utc)


class RegistroColetaRequest(BaseModel):
    DS_CLIENT_UUID: str = Field(
        min_length=8,
        max_length=64,
        description="UUID gerado no aparelho. Chave de idempotência.",
    )
    DS_CODIGO_FORMULARIO: str = Field(min_length=1, max_length=60)
    NU_VERSAO_FORMULARIO: int = Field(ge=1, description="Versão do formulário usada em campo.")
    DS_RESPOSTAS: dict[str, Any] = Field(
        description="Respostas, uma chave por código de pergunta da versão declarada."
    )
    DT_COLETA: datetime = Field(description="Momento real da coleta no aparelho.")
    NU_VERSAO: int = Field(default=1, ge=1, description="Contador de edições no aparelho.")
    NU_LATITUDE: float | None = Field(default=None, ge=-90, le=90)
    NU_LONGITUDE: float | None = Field(default=None, ge=-180, le=180)
    NU_PRECISAO_GPS: float | None = Field(default=None, ge=0)
    ANEXOS: list[AnexoColetaRequest] = Field(default_factory=list, max_length=50)

    _utc = field_validator("DT_COLETA")(_normalizar_utc)


class LoteColetaRequest(BaseModel):
    DS_LOTE: str | None = Field(default=None, max_length=64)
    LOCALIZACAO: LocalizacaoRequest | None = None
    REGISTROS: list[RegistroColetaRequest] = Field(min_length=1)

    @field_validator("REGISTROS")
    @classmethod
    def validar_tamanho_lote(cls, valor: list[RegistroColetaRequest]):
        if len(valor) > settings.coleta_max_registros_lote:
            raise ValueError(
                f"O lote excede o máximo de {settings.coleta_max_registros_lote} registros."
            )
        return valor


# ============================================================
# SINCRONIZAÇÃO (SAÍDA)
# ============================================================


class AnexoPendenteResponse(BaseModel):
    CO_SEQ_COLETA_ANEXO: int
    DS_CLIENT_UUID: str
    CO_TP_MIDIA: int
    CO_ST_ENVIO: int
    DS_CAMINHO_UPLOAD: str


class ResultadoRegistroResponse(BaseModel):
    DS_CLIENT_UUID: str
    CO_ST_SINCRONIZACAO: StatusSincronizacaoColeta
    CO_SEQ_COLETA: int | None = None
    NU_VERSAO_SERVIDOR: int | None = None
    DS_MENSAGEM: str | None = None
    DS_ERROS: list[dict[str, Any]] | None = Field(
        default=None,
        description="Em caso de erro, os campos reprovados e o motivo de cada um.",
    )
    ST_FORMULARIO_DESATUALIZADO: bool = False
    NU_VERSAO_VIGENTE: int | None = None
    ANEXOS_PENDENTES: list[AnexoPendenteResponse] = Field(default_factory=list)


class FormularioDesatualizadoResponse(BaseModel):
    DS_CODIGO_FORMULARIO: str
    NU_VERSAO_ENVIADA: int
    NU_VERSAO_VIGENTE: int | None = None
    NU_REGISTROS: int


class LoteColetaResponse(BaseModel):
    DS_LOTE: str
    NU_RECEBIDOS: int
    NU_CRIADOS: int
    NU_ATUALIZADOS: int
    NU_IGNORADOS: int
    NU_CONFLITOS: int
    NU_ERROS: int
    DT_SINCRONIZACAO: datetime
    FORMULARIOS_DESATUALIZADOS: list[FormularioDesatualizadoResponse] = Field(default_factory=list)
    RESULTADOS: list[ResultadoRegistroResponse]


class ColetaConfirmadaResponse(BaseModel):
    DS_CLIENT_UUID: str
    CO_SEQ_COLETA: int
    NU_VERSAO: int
    DT_SINCRONIZACAO: datetime | None = None
    NU_ANEXOS_PENDENTES: int = 0


class StatusSincronizacaoResponse(BaseModel):
    DS_DISPOSITIVO: str
    DT_ULTIMA_SINCRONIZACAO: datetime | None = None
    NU_TOTAL_CONFIRMADOS: int
    NU_ANEXOS_PENDENTES: int
    CONFIRMADOS: list[ColetaConfirmadaResponse]


# ============================================================
# ANEXO
# ============================================================


class ColetaAnexoResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    CO_SEQ_COLETA_ANEXO: int
    DS_CLIENT_UUID: str
    CO_COLETA: int
    CO_TP_MIDIA: int
    NO_ARQUIVO: str | None = None
    NU_TAMANHO_BYTES: int | None = None
    DS_CONTENT_TYPE: str | None = None
    DS_CHECKSUM: str | None = None
    DT_UPLOAD: datetime | None = None
    CO_ST_ENVIO: int
    NU_TENTATIVAS: int
    DS_ERRO: str | None = None
    DT_COLETA: datetime | None = None
    DT_REGISTRO: datetime


class EnvioAnexoResponse(BaseModel):
    ST_SUCESSO: bool
    DS_MENSAGEM: str
    ANEXO: ColetaAnexoResponse


# ============================================================
# PORTAL
# ============================================================


class ColetaResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    CO_SEQ_COLETA: int
    DS_CLIENT_UUID: str
    CO_USUARIO: int
    NO_USUARIO: str | None = None
    NO_FORMULARIO: str | None = None
    DS_DISPOSITIVO: str
    CO_FORMULARIO_VERSAO: int
    DS_CODIGO_FORMULARIO: str
    NU_VERSAO_FORMULARIO: int
    DT_COLETA: datetime
    NU_LATITUDE: float | None = None
    NU_LONGITUDE: float | None = None
    NU_PRECISAO_GPS: float | None = None
    NU_VERSAO: int
    CO_ST_SINCRONIZACAO: int
    DT_SINCRONIZACAO: datetime | None = None
    NU_TOTAL_ANEXOS: int = 0

    # Auditoria
    DT_REGISTRO: datetime
    DT_ATUALIZACAO: datetime
    ST_REGISTRO_ATIVO: int


class ColetaDetalheResponse(ColetaResponse):
    DS_RESPOSTAS: dict[str, Any]
    DS_ESTRUTURA: dict[str, Any] = Field(
        description="Estrutura da versão do formulário usada na coleta, para exibir as respostas."
    )
    ANEXOS: list[ColetaAnexoResponse] = Field(default_factory=list)
