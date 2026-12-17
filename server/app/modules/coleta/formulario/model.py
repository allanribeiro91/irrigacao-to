from datetime import datetime
from typing import Any

from sqlalchemy import BigInteger, DateTime, ForeignKey, Integer, String, Text, func, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.config import settings
from app.core.database import Base


class ColetaFormulario(Base):
    __tablename__ = "tb_coleta_formulario"
    __table_args__ = {"schema": settings.db_schema}

    # ========================================================
    # IDENTIFICAÇÃO
    # ========================================================

    CO_SEQ_FORMULARIO: Mapped[int] = mapped_column(
        "co_seq_formulario", BigInteger, primary_key=True, autoincrement=True
    )
    DS_CODIGO: Mapped[str] = mapped_column("ds_codigo", String(60), nullable=False, unique=True)
    NO_FORMULARIO: Mapped[str] = mapped_column("no_formulario", String(200), nullable=False)
    DS_DESCRICAO: Mapped[str | None] = mapped_column("ds_descricao", Text)
    DS_CATEGORIA: Mapped[str | None] = mapped_column("ds_categoria", String(60))

    # ========================================================
    # ACESSO E VERSÃO VIGENTE
    # ========================================================

    DS_TIPOS_USUARIO: Mapped[list[int]] = mapped_column(
        "ds_tipos_usuario", JSONB, nullable=False, server_default=text("'[]'::jsonb")
    )
    NU_VERSAO_PUBLICADA: Mapped[int | None] = mapped_column("nu_versao_publicada", Integer)

    # ========================================================
    # AUDITORIA E EXCLUSÃO LÓGICA
    # ========================================================

    DT_REGISTRO: Mapped[datetime] = mapped_column(
        "dt_registro", DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    CO_USUARIO_REGISTRO: Mapped[int] = mapped_column("co_usuario_registro", BigInteger)
    DT_ATUALIZACAO: Mapped[datetime] = mapped_column(
        "dt_atualizacao", DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    CO_USUARIO_ATUALIZACAO: Mapped[int] = mapped_column("co_usuario_atualizacao", BigInteger)
    DS_OBSERVACOES: Mapped[str | None] = mapped_column("ds_observacoes", Text)
    ST_REGISTRO_ATIVO: Mapped[int] = mapped_column(
        "st_registro_ativo", Integer, nullable=False, server_default=text("6")
    )

    # ========================================================
    # RELACIONAMENTOS
    # ========================================================

    versoes: Mapped[list["ColetaFormularioVersao"]] = relationship(
        back_populates="formulario",
        order_by="ColetaFormularioVersao.NU_VERSAO",
        lazy="selectin",
    )


class ColetaFormularioVersao(Base):
    __tablename__ = "tb_coleta_formulario_versao"
    __table_args__ = {"schema": settings.db_schema}

    # ========================================================
    # IDENTIFICAÇÃO
    # ========================================================

    CO_SEQ_FORMULARIO_VERSAO: Mapped[int] = mapped_column(
        "co_seq_formulario_versao", BigInteger, primary_key=True, autoincrement=True
    )
    CO_FORMULARIO: Mapped[int] = mapped_column(
        "co_formulario",
        BigInteger,
        ForeignKey(f"{settings.db_schema}.tb_coleta_formulario.co_seq_formulario"),
        nullable=False,
    )
    NU_VERSAO: Mapped[int] = mapped_column("nu_versao", Integer, nullable=False)
    CO_ST_VERSAO: Mapped[int] = mapped_column("co_st_versao", BigInteger, nullable=False)

    # ========================================================
    # ESTRUTURA COMPILADA
    # ========================================================

    DS_ESTRUTURA: Mapped[dict[str, Any]] = mapped_column("ds_estrutura", JSONB, nullable=False)
    DS_HASH: Mapped[str] = mapped_column("ds_hash", String(64), nullable=False)
    DS_NOTAS: Mapped[str | None] = mapped_column("ds_notas", Text)

    # ========================================================
    # PUBLICAÇÃO
    # ========================================================

    DT_PUBLICACAO: Mapped[datetime] = mapped_column(
        "dt_publicacao", DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    DT_SUBSTITUICAO: Mapped[datetime | None] = mapped_column(
        "dt_substituicao", DateTime(timezone=True)
    )

    # ========================================================
    # AUDITORIA E EXCLUSÃO LÓGICA
    # ========================================================

    DT_REGISTRO: Mapped[datetime] = mapped_column(
        "dt_registro", DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    CO_USUARIO_REGISTRO: Mapped[int] = mapped_column("co_usuario_registro", BigInteger)
    DT_ATUALIZACAO: Mapped[datetime] = mapped_column(
        "dt_atualizacao", DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    CO_USUARIO_ATUALIZACAO: Mapped[int] = mapped_column("co_usuario_atualizacao", BigInteger)
    DS_OBSERVACOES: Mapped[str | None] = mapped_column("ds_observacoes", Text)
    ST_REGISTRO_ATIVO: Mapped[int] = mapped_column(
        "st_registro_ativo", Integer, nullable=False, server_default=text("6")
    )

    # ========================================================
    # RELACIONAMENTOS
    # ========================================================

    formulario: Mapped[ColetaFormulario] = relationship(back_populates="versoes", lazy="joined")
