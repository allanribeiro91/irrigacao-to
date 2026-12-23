from __future__ import annotations

from datetime import date, datetime

from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator


class CatalogoDadoBase(BaseModel):
    CO_IDENTIFICADOR: str = Field(max_length=100, pattern=r"^[a-z0-9]+(_[a-z0-9]+)*$")
    NO_CONJUNTO_DADO: str = Field(min_length=2, max_length=255)
    DS_DESCRICAO: str = Field(min_length=1)

    CO_TP_DADO: Literal[10, 11, 12, 13]
    CO_TEMA: Literal[15, 16, 17, 18, 19, 20]

    NO_FONTE: str = Field(min_length=1, max_length=200)
    DS_ORIGEM: str | None = Field(default=None, max_length=255)
    DS_IDENTIFICADOR_ORIGEM: str | None = Field(
        default=None,
        max_length=255,
    )
    DS_URL_FONTE: str | None = None
    DS_URL_ACESSO: str | None = None
    DS_LICENCA: str | None = None

    CO_PERIODICIDADE: Literal[22, 23, 24, 25, 26, 27, 28, 29, 30] | None = None
    DT_ULTIMA_BUSCA: datetime | None = None
    DT_ATUALIZACAO_FONTE: date | None = None
    DT_REFERENCIA_INICIO: date | None = None
    DT_REFERENCIA_FIM: date | None = None

    DS_ABRANGENCIA_TERRITORIAL: str | None = None
    DS_GRANULARIDADE: str | None = Field(
        default=None,
        max_length=150,
    )
    DS_LIMITACOES: str | None = None

    DT_TRATAMENTO: datetime | None = None
    DS_METADADOS: dict[str, Any] = Field(default_factory=dict)
    DS_OBSERVACOES: str | None = None

    @model_validator(mode="after")
    def validar_referencia(self):
        if (self.DT_REFERENCIA_INICIO is not None and self.DT_REFERENCIA_FIM is not None
                and self.DT_REFERENCIA_INICIO > self.DT_REFERENCIA_FIM):
            raise ValueError("A data inicial não pode ser posterior à data final.")
        return self


class CatalogoDadoCreate(CatalogoDadoBase):
    model_config = ConfigDict(extra="forbid")


class CatalogoDadoUpdate(CatalogoDadoBase):
    model_config = ConfigDict(extra="forbid")


class CatalogoArquivoBase(BaseModel):
    CO_IDENTIFICADOR: str = Field(max_length=100, pattern=r"^[a-z0-9]+(_[a-z0-9]+)*$")
    CO_TP_ARQUIVO: Literal[34, 35, 36, 37, 38]
    DS_DESCRICAO: str | None = None
    NU_REGISTROS: int | None = Field(default=None, ge=0)
    NU_COLUNAS: int | None = Field(default=None, gt=0)
    DS_METADADOS: dict[str, Any] = Field(default_factory=dict)
    NU_ORDEM: int = Field(default=0, ge=0)
    DS_OBSERVACOES: str | None = None


class CatalogoArquivoCreate(CatalogoArquivoBase):
    model_config = ConfigDict(extra="forbid")


class CatalogoArquivoUpdate(CatalogoArquivoCreate):
    pass


class CatalogoArquivoResponse(CatalogoArquivoBase):
    model_config = ConfigDict(from_attributes=True)
    CO_SEQ_CATALOGO_ARQUIVO: int
    CO_CATALOGO: int
    NO_ARQUIVO: str
    NO_FORMATO: str
    NO_BUCKET: str | None = None
    DS_OBJECT_KEY: str | None = None
    NU_TAMANHO_BYTES: int
    DS_CONTENT_TYPE: str
    DS_CHECKSUM: str
    DT_UPLOAD: datetime | None = None
    DT_REGISTRO: datetime
    CO_USUARIO_REGISTRO: int
    DT_ATUALIZACAO: datetime
    CO_USUARIO_ATUALIZACAO: int
    ST_REGISTRO_ATIVO: int


class CatalogoDadoResponse(CatalogoDadoBase):
    model_config = ConfigDict(from_attributes=True)
    CO_SEQ_CATALOGO: int
    DT_REGISTRO: datetime
    CO_USUARIO_REGISTRO: int
    DT_ATUALIZACAO: datetime
    CO_USUARIO_ATUALIZACAO: int
    ST_REGISTRO_ATIVO: int
