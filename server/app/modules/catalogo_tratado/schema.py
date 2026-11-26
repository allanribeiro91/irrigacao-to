from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field

from app.core.enums import TipoTratamentoDado


# ============================================================
# BASE
# ============================================================

class CatalogoDadoTratadoBase(BaseModel):
    CO_CATALOGO_DADO: int
    CO_TP_TRATAMENTO: TipoTratamentoDado
    DS_OBJECT_KEY_ORIGEM: str = Field(min_length=1,)
    DS_CHECKSUM_ORIGEM: str = Field(pattern=r"^[a-f0-9]{64}$",)
    NO_FORMATO: str = Field(min_length=1, max_length=50,)
    NO_ARQUIVO: str = Field(min_length=1, max_length=255,)
    DS_OBJECT_KEY: str = Field(min_length=1,)
    NU_TAMANHO_BYTES: int = Field( gt=0,)
    DS_CONTENT_TYPE: str = Field(min_length=1, max_length=255,)
    DS_CHECKSUM: str = Field(pattern=r"^[a-f0-9]{64}$",)
    DS_METADADOS: dict[str, Any] | None = None
    DS_OBSERVACOES: str | None = None


# ============================================================
# CREATE
# ============================================================
class CatalogoDadoTratadoCreate(CatalogoDadoTratadoBase):
    pass


# ============================================================
# RESPONSE
# ============================================================
class CatalogoDadoTratadoResponse(CatalogoDadoTratadoBase):

    model_config = ConfigDict(from_attributes=True)
    CO_SEQ_CATALOGO_DADO_TRATADO: int
    DT_TRATAMENTO: datetime
    DT_REGISTRO: datetime
    CO_USUARIO_REGISTRO: int
    DT_ATUALIZACAO: datetime
    CO_USUARIO_ATUALIZACAO: int
    ST_REGISTRO_ATIVO: int