from datetime import datetime
from typing import Any

from sqlalchemy import BigInteger, DateTime, Float, ForeignKey, Integer, String, Text, func, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.config import settings
from app.core.database import Base
from app.modules.coleta.formulario.model import ColetaFormularioVersao
from app.modules.usuario.model import Usuario


class Coleta(Base):
    __tablename__ = "tb_coleta"
    __table_args__ = {"schema": settings.db_schema}

    # ========================================================
    # IDENTIFICAÇÃO E ORIGEM
    # ========================================================

    CO_SEQ_COLETA: Mapped[int] = mapped_column(
        "co_seq_coleta", BigInteger, primary_key=True, autoincrement=True
    )
    DS_CLIENT_UUID: Mapped[str] = mapped_column(
        "ds_client_uuid", String(64), nullable=False, unique=True
    )
    CO_USUARIO: Mapped[int] = mapped_column(
        "co_usuario",
        BigInteger,
        ForeignKey(f"{settings.db_schema}.tb_usuario.co_seq_usuario"),
        nullable=False,
    )
    CO_SESSAO_DISPOSITIVO: Mapped[int | None] = mapped_column(
        "co_sessao_dispositivo",
        BigInteger,
        ForeignKey(f"{settings.db_schema}.tb_coleta_sessao_dispositivo.co_seq_sessao_dispositivo"),
    )
    DS_DISPOSITIVO: Mapped[str] = mapped_column("ds_dispositivo", String(120), nullable=False)
    DS_LOTE: Mapped[str | None] = mapped_column("ds_lote", String(64))

    # ========================================================
    # FORMULÁRIO UTILIZADO
    # ========================================================

    CO_FORMULARIO_VERSAO: Mapped[int] = mapped_column(
        "co_formulario_versao",
        BigInteger,
        ForeignKey(f"{settings.db_schema}.tb_coleta_formulario_versao.co_seq_formulario_versao"),
        nullable=False,
    )
    DS_CODIGO_FORMULARIO: Mapped[str] = mapped_column(
        "ds_codigo_formulario", String(60), nullable=False
    )
    NU_VERSAO_FORMULARIO: Mapped[int] = mapped_column(
        "nu_versao_formulario", Integer, nullable=False
    )

    # ========================================================
    # CONTEÚDO COLETADO
    # ========================================================

    DS_RESPOSTAS: Mapped[dict[str, Any]] = mapped_column("ds_respostas", JSONB, nullable=False)
    DT_COLETA: Mapped[datetime] = mapped_column(
        "dt_coleta", DateTime(timezone=True), nullable=False
    )
    NU_LATITUDE: Mapped[float | None] = mapped_column("nu_latitude", Float)
    NU_LONGITUDE: Mapped[float | None] = mapped_column("nu_longitude", Float)
    NU_PRECISAO_GPS: Mapped[float | None] = mapped_column("nu_precisao_gps", Float)

    # ========================================================
    # SINCRONIZAÇÃO
    # ========================================================

    NU_VERSAO: Mapped[int] = mapped_column(
        "nu_versao", Integer, nullable=False, server_default=text("1")
    )
    CO_ST_SINCRONIZACAO: Mapped[int] = mapped_column(
        "co_st_sincronizacao", BigInteger, nullable=False
    )
    DT_SINCRONIZACAO: Mapped[datetime | None] = mapped_column(
        "dt_sincronizacao", DateTime(timezone=True)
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

    usuario: Mapped[Usuario] = relationship(foreign_keys=[CO_USUARIO], lazy="joined")
    formulario_versao: Mapped[ColetaFormularioVersao] = relationship(
        foreign_keys=[CO_FORMULARIO_VERSAO], lazy="joined"
    )
    anexos: Mapped[list["ColetaAnexo"]] = relationship(
        back_populates="coleta",
        order_by="ColetaAnexo.CO_SEQ_COLETA_ANEXO",
        lazy="selectin",
    )


class ColetaAnexo(Base):
    __tablename__ = "tb_coleta_anexo"
    __table_args__ = {"schema": settings.db_schema}

    # ========================================================
    # IDENTIFICAÇÃO
    # ========================================================

    CO_SEQ_COLETA_ANEXO: Mapped[int] = mapped_column(
        "co_seq_coleta_anexo", BigInteger, primary_key=True, autoincrement=True
    )
    DS_CLIENT_UUID: Mapped[str] = mapped_column(
        "ds_client_uuid", String(64), nullable=False, unique=True
    )
    CO_COLETA: Mapped[int] = mapped_column(
        "co_coleta",
        BigInteger,
        ForeignKey(f"{settings.db_schema}.tb_coleta.co_seq_coleta"),
        nullable=False,
    )
    CO_USUARIO: Mapped[int] = mapped_column(
        "co_usuario",
        BigInteger,
        ForeignKey(f"{settings.db_schema}.tb_usuario.co_seq_usuario"),
        nullable=False,
    )
    CO_TP_MIDIA: Mapped[int] = mapped_column("co_tp_midia", BigInteger, nullable=False)

    # ========================================================
    # ARMAZENAMENTO DO ARQUIVO
    # ========================================================

    NO_ARQUIVO: Mapped[str | None] = mapped_column("no_arquivo", String(255))
    DS_OBJECT_KEY: Mapped[str | None] = mapped_column("ds_object_key", Text, unique=True)
    NU_TAMANHO_BYTES: Mapped[int | None] = mapped_column("nu_tamanho_bytes", BigInteger)
    DS_CONTENT_TYPE: Mapped[str | None] = mapped_column("ds_content_type", String(255))
    DS_CHECKSUM: Mapped[str | None] = mapped_column("ds_checksum", String(64))
    DT_UPLOAD: Mapped[datetime | None] = mapped_column("dt_upload", DateTime(timezone=True))

    # ========================================================
    # ENVIO
    # ========================================================

    CO_ST_ENVIO: Mapped[int] = mapped_column("co_st_envio", BigInteger, nullable=False)
    NU_TENTATIVAS: Mapped[int] = mapped_column(
        "nu_tentativas", Integer, nullable=False, server_default=text("0")
    )
    DS_ERRO: Mapped[str | None] = mapped_column("ds_erro", Text)
    DT_COLETA: Mapped[datetime | None] = mapped_column("dt_coleta", DateTime(timezone=True))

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

    coleta: Mapped[Coleta] = relationship(back_populates="anexos")
