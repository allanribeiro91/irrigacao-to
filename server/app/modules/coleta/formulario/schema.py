from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict

# ============================================================
# PORTAL
# ============================================================


class ColetaFormularioResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    CO_SEQ_FORMULARIO: int
    DS_CODIGO: str
    NO_FORMULARIO: str
    DS_DESCRICAO: str | None = None
    DS_CATEGORIA: str | None = None
    DS_TIPOS_USUARIO: list[int]
    NU_VERSAO_PUBLICADA: int | None = None

    # Totais calculados
    NU_TOTAL_PERGUNTAS: int = 0
    NU_TOTAL_COLETAS: int = 0

    # Auditoria
    DT_REGISTRO: datetime
    DT_ATUALIZACAO: datetime
    ST_REGISTRO_ATIVO: int


class ColetaFormularioVersaoResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    CO_SEQ_FORMULARIO_VERSAO: int
    CO_FORMULARIO: int
    NU_VERSAO: int
    CO_ST_VERSAO: int
    DS_HASH: str
    DS_NOTAS: str | None = None
    DT_PUBLICACAO: datetime
    DT_SUBSTITUICAO: datetime | None = None
    DS_ESTRUTURA: dict[str, Any]


# ============================================================
# APLICATIVO
# ============================================================


class CatalogoFormularioItemResponse(BaseModel):
    """Linha do manifesto que o aplicativo compara com a cópia offline."""

    DS_CODIGO: str
    NO_FORMULARIO: str
    DS_DESCRICAO: str | None = None
    DS_CATEGORIA: str | None = None
    NU_VERSAO: int
    DS_HASH: str
    DT_PUBLICACAO: datetime
    NU_TOTAL_PERGUNTAS: int


class CatalogoFormularioResponse(BaseModel):
    DT_GERACAO: datetime
    DS_HASH_CATALOGO: str
    NU_TOTAL: int
    FORMULARIOS: list[CatalogoFormularioItemResponse]


class EstruturaFormularioResponse(BaseModel):
    """Pacote que o aplicativo guarda no aparelho para renderizar e validar offline."""

    DS_CODIGO: str
    NU_VERSAO: int
    DS_HASH: str
    CO_ST_VERSAO: int
    ST_VIGENTE: bool
    DT_PUBLICACAO: datetime
    DS_ESTRUTURA: dict[str, Any]
