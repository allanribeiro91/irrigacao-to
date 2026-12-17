from __future__ import annotations

from datetime import date, datetime
from typing import Any

from sqlalchemy import BigInteger, CheckConstraint, Date, DateTime, ForeignKey, Identity, Integer, String, Text, UniqueConstraint, func, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


class CatalogoDado(Base):
    __tablename__ = "tb_catalogo"
    __table_args__ = {"schema": "scportaldados"}
    CO_SEQ_CATALOGO: Mapped[int] = mapped_column("co_seq_catalogo", BigInteger, Identity(), primary_key=True)
    CO_IDENTIFICADOR: Mapped[str] = mapped_column("co_identificador", String(100), nullable=False, unique=True)
    NO_CONJUNTO_DADO: Mapped[str] = mapped_column("no_conjunto_dado", String(255), nullable=False)
    DS_DESCRICAO: Mapped[str] = mapped_column("ds_descricao", Text, nullable=False)
    CO_TP_DADO: Mapped[int] = mapped_column("co_tp_dado", BigInteger, ForeignKey("scportaldados.tb_dominio.co_seq_dominio", onupdate="RESTRICT", ondelete="RESTRICT"), nullable=False)
    CO_TEMA: Mapped[int] = mapped_column("co_tema", BigInteger, ForeignKey("scportaldados.tb_dominio.co_seq_dominio", onupdate="RESTRICT", ondelete="RESTRICT"), nullable=False)
    NO_FONTE: Mapped[str] = mapped_column("no_fonte", String(200), nullable=False)
    DS_ORIGEM: Mapped[str | None] = mapped_column("ds_origem", String(255), nullable=True)
    DS_IDENTIFICADOR_ORIGEM: Mapped[str | None] = mapped_column("ds_identificador_origem", String(255), nullable=True)
    DS_URL_FONTE: Mapped[str | None] = mapped_column("ds_url_fonte", Text, nullable=True)
    DS_URL_ACESSO: Mapped[str | None] = mapped_column("ds_url_acesso", Text, nullable=True)
    DS_LICENCA: Mapped[str | None] = mapped_column("ds_licenca", Text, nullable=True)
    CO_PERIODICIDADE: Mapped[int | None] = mapped_column("co_periodicidade", BigInteger, ForeignKey("scportaldados.tb_dominio.co_seq_dominio", onupdate="RESTRICT", ondelete="RESTRICT"), nullable=True)
    DT_ULTIMA_BUSCA: Mapped[datetime | None] = mapped_column("dt_ultima_busca", DateTime(timezone=True), nullable=True)
    DT_ATUALIZACAO_FONTE: Mapped[date | None] = mapped_column("dt_atualizacao_fonte", Date, nullable=True)
    DT_REFERENCIA_INICIO: Mapped[date | None] = mapped_column("dt_referencia_inicio", Date, nullable=True)
    DT_REFERENCIA_FIM: Mapped[date | None] = mapped_column("dt_referencia_fim", Date, nullable=True)
    DS_ABRANGENCIA_TERRITORIAL: Mapped[str | None] = mapped_column("ds_abrangencia_territorial", Text, nullable=True)
    DS_GRANULARIDADE: Mapped[str | None] = mapped_column("ds_granularidade", String(150), nullable=True)
    DS_LIMITACOES: Mapped[str | None] = mapped_column("ds_limitacoes", Text, nullable=True)
    DT_TRATAMENTO: Mapped[datetime | None] = mapped_column("dt_tratamento", DateTime(timezone=True), nullable=True)
    DS_METADADOS: Mapped[dict[str, Any]] = mapped_column("ds_metadados", JSONB, nullable=False, server_default=text("'{}'::jsonb"))
    DT_REGISTRO: Mapped[datetime] = mapped_column("dt_registro", DateTime(timezone=True), nullable=False, server_default=func.now())
    CO_USUARIO_REGISTRO: Mapped[int] = mapped_column("co_usuario_registro", BigInteger, ForeignKey("scportaldados.tb_usuario.co_seq_usuario", onupdate="RESTRICT", ondelete="RESTRICT"), nullable=False)
    DT_ATUALIZACAO: Mapped[datetime] = mapped_column("dt_atualizacao", DateTime(timezone=True), nullable=False, server_default=func.now())
    CO_USUARIO_ATUALIZACAO: Mapped[int] = mapped_column("co_usuario_atualizacao", BigInteger, ForeignKey("scportaldados.tb_usuario.co_seq_usuario", onupdate="RESTRICT", ondelete="RESTRICT"), nullable=False)
    DS_OBSERVACOES: Mapped[str | None] = mapped_column("ds_observacoes", Text, nullable=True)
    ST_REGISTRO_ATIVO: Mapped[int] = mapped_column("st_registro_ativo", Integer, ForeignKey("scportaldados.tb_dominio.co_seq_dominio", onupdate="RESTRICT", ondelete="RESTRICT"), nullable=False, server_default="6")

    arquivos: Mapped[list[CatalogoArquivo]] = relationship(back_populates="catalogo", lazy="select", order_by="CatalogoArquivo.NU_ORDEM, CatalogoArquivo.CO_SEQ_CATALOGO_ARQUIVO")

class CatalogoArquivo(Base):
    __tablename__ = "tb_catalogo_arquivo"
    __table_args__ = (
        UniqueConstraint("co_catalogo", "co_identificador"),
        UniqueConstraint("no_bucket", "ds_object_key"),
        CheckConstraint(
            "(no_bucket IS NULL AND ds_object_key IS NULL AND dt_upload IS NULL) OR "
            "(no_bucket IS NOT NULL AND btrim(no_bucket) <> '' AND "
            "ds_object_key IS NOT NULL AND btrim(ds_object_key) <> '' AND dt_upload IS NOT NULL)",
            name="ck_tb_catalogo_arquivo_publicacao",
        ),
        {"schema": "scportaldados"},
    )
    CO_SEQ_CATALOGO_ARQUIVO: Mapped[int] = mapped_column("co_seq_catalogo_arquivo", BigInteger, Identity(), primary_key=True)
    CO_CATALOGO: Mapped[int] = mapped_column("co_catalogo", BigInteger, ForeignKey("scportaldados.tb_catalogo.co_seq_catalogo", onupdate="RESTRICT", ondelete="RESTRICT"), nullable=False)
    CO_TP_ARQUIVO: Mapped[int] = mapped_column("co_tp_arquivo", BigInteger, ForeignKey("scportaldados.tb_dominio.co_seq_dominio", onupdate="RESTRICT", ondelete="RESTRICT"), nullable=False)
    CO_IDENTIFICADOR: Mapped[str] = mapped_column("co_identificador", String(100), nullable=False)
    NO_ARQUIVO: Mapped[str] = mapped_column("no_arquivo", String(255), nullable=False)
    DS_DESCRICAO: Mapped[str | None] = mapped_column("ds_descricao", Text, nullable=True)
    NO_FORMATO: Mapped[str] = mapped_column("no_formato", String(50), nullable=False)
    NO_BUCKET: Mapped[str | None] = mapped_column("no_bucket", String(255), nullable=True)
    DS_OBJECT_KEY: Mapped[str | None] = mapped_column("ds_object_key", Text, nullable=True)
    NU_TAMANHO_BYTES: Mapped[int] = mapped_column("nu_tamanho_bytes", BigInteger, nullable=False)
    DS_CONTENT_TYPE: Mapped[str] = mapped_column("ds_content_type", String(255), nullable=False)
    DS_CHECKSUM: Mapped[str] = mapped_column("ds_checksum", String(64), nullable=False)
    DT_UPLOAD: Mapped[datetime | None] = mapped_column("dt_upload", DateTime(timezone=True), nullable=True)
    NU_REGISTROS: Mapped[int | None] = mapped_column("nu_registros", BigInteger, nullable=True)
    NU_COLUNAS: Mapped[int | None] = mapped_column("nu_colunas", Integer, nullable=True)
    DS_METADADOS: Mapped[dict[str, Any]] = mapped_column("ds_metadados", JSONB, nullable=False, server_default=text("'{}'::jsonb"))
    NU_ORDEM: Mapped[int] = mapped_column("nu_ordem", Integer, nullable=False, server_default="0")
    DT_REGISTRO: Mapped[datetime] = mapped_column("dt_registro", DateTime(timezone=True), nullable=False, server_default=func.now())
    CO_USUARIO_REGISTRO: Mapped[int] = mapped_column("co_usuario_registro", BigInteger, ForeignKey("scportaldados.tb_usuario.co_seq_usuario", onupdate="RESTRICT", ondelete="RESTRICT"), nullable=False)
    DT_ATUALIZACAO: Mapped[datetime] = mapped_column("dt_atualizacao", DateTime(timezone=True), nullable=False, server_default=func.now())
    CO_USUARIO_ATUALIZACAO: Mapped[int] = mapped_column("co_usuario_atualizacao", BigInteger, ForeignKey("scportaldados.tb_usuario.co_seq_usuario", onupdate="RESTRICT", ondelete="RESTRICT"), nullable=False)
    DS_OBSERVACOES: Mapped[str | None] = mapped_column("ds_observacoes", Text, nullable=True)
    ST_REGISTRO_ATIVO: Mapped[int] = mapped_column("st_registro_ativo", Integer, ForeignKey("scportaldados.tb_dominio.co_seq_dominio", onupdate="RESTRICT", ondelete="RESTRICT"), nullable=False, server_default="6")

    catalogo: Mapped[CatalogoDado] = relationship(back_populates="arquivos")
