from datetime import datetime
from typing import Any

from sqlalchemy import BigInteger, DateTime, ForeignKey, Integer, Numeric, String, func, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.config import settings
from app.core.database import Base
from app.modules.usuario.model import Dominio, Usuario


class SessaoDispositivo(Base):
    __tablename__ = "tb_coleta_sessao_dispositivo"
    __table_args__ = {"schema": settings.db_schema}

    # ========================================================
    # IDENTIFICAÇÃO
    # ========================================================

    CO_SEQ_SESSAO_DISPOSITIVO: Mapped[int] = mapped_column(
        "co_seq_sessao_dispositivo",
        BigInteger,
        primary_key=True,
        autoincrement=True,
    )
    CO_USUARIO: Mapped[int] = mapped_column(
        "co_usuario",
        BigInteger,
        ForeignKey(f"{settings.db_schema}.tb_usuario.co_seq_usuario"),
        nullable=False,
    )
    DS_DISPOSITIVO: Mapped[str] = mapped_column("ds_dispositivo", String(120), nullable=False)
    NO_DISPOSITIVO: Mapped[str | None] = mapped_column("no_dispositivo", String(120))
    DS_PLATAFORMA: Mapped[str | None] = mapped_column("ds_plataforma", String(30))
    DS_VERSAO_APLICATIVO: Mapped[str | None] = mapped_column("ds_versao_aplicativo", String(30))

    # ========================================================
    # RENOVAÇÃO DE TOKEN
    # ========================================================

    DS_TOKEN_HASH: Mapped[str] = mapped_column("ds_token_hash", String(64), nullable=False)
    DT_EXPIRACAO: Mapped[datetime] = mapped_column(
        "dt_expiracao", DateTime(timezone=True), nullable=False
    )
    DT_REVOGACAO: Mapped[datetime | None] = mapped_column("dt_revogacao", DateTime(timezone=True))

    # ========================================================
    # USO
    # ========================================================

    DT_ULTIMO_ACESSO: Mapped[datetime | None] = mapped_column(
        "dt_ultimo_acesso", DateTime(timezone=True)
    )
    DT_ULTIMA_SINCRONIZACAO: Mapped[datetime | None] = mapped_column(
        "dt_ultima_sincronizacao", DateTime(timezone=True)
    )
    # {código: {"versao": n, "dt": ISO}}: última versão baixada de cada formulário.
    DS_FORMULARIOS: Mapped[dict[str, Any]] = mapped_column(
        "ds_formularios", JSONB, nullable=False, server_default=text("'{}'::jsonb")
    )
    NU_LATITUDE: Mapped[float | None] = mapped_column("nu_latitude", Numeric(9, 6, asdecimal=False))
    NU_LONGITUDE: Mapped[float | None] = mapped_column(
        "nu_longitude", Numeric(9, 6, asdecimal=False)
    )
    NU_PRECISAO_M: Mapped[float | None] = mapped_column(
        "nu_precisao_m", Numeric(9, 1, asdecimal=False)
    )
    DT_LOCALIZACAO: Mapped[datetime | None] = mapped_column(
        "dt_localizacao", DateTime(timezone=True)
    )

    # ========================================================
    # AUDITORIA E EXCLUSÃO LÓGICA
    # ========================================================

    DT_REGISTRO: Mapped[datetime] = mapped_column(
        "dt_registro", DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    DT_ATUALIZACAO: Mapped[datetime] = mapped_column(
        "dt_atualizacao", DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    ST_REGISTRO_ATIVO: Mapped[int] = mapped_column(
        "st_registro_ativo", Integer, nullable=False, server_default=text("6")
    )

    # ========================================================
    # RELACIONAMENTOS
    # ========================================================

    usuario: Mapped[Usuario] = relationship(foreign_keys=[CO_USUARIO], lazy="joined")


class ColetaAcesso(Base):
    """Histórico de acessos do aplicativo. Somente inclusão."""

    __tablename__ = "tb_coleta_acesso"
    __table_args__ = {"schema": settings.db_schema}

    CO_SEQ_COLETA_ACESSO: Mapped[int] = mapped_column(
        "co_seq_coleta_acesso",
        BigInteger,
        primary_key=True,
        autoincrement=True,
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
    CO_TP_EVENTO: Mapped[int] = mapped_column(
        "co_tp_evento",
        Integer,
        ForeignKey(f"{settings.db_schema}.tb_dominio.co_seq_dominio"),
        nullable=False,
    )

    # Dados do aparelho copiados no momento do evento.
    DS_DISPOSITIVO: Mapped[str | None] = mapped_column("ds_dispositivo", String(120))
    NO_DISPOSITIVO: Mapped[str | None] = mapped_column("no_dispositivo", String(120))
    DS_PLATAFORMA: Mapped[str | None] = mapped_column("ds_plataforma", String(30))
    DS_VERSAO_APLICATIVO: Mapped[str | None] = mapped_column("ds_versao_aplicativo", String(30))
    DS_IP: Mapped[str | None] = mapped_column("ds_ip", String(45))
    DS_DETALHE: Mapped[str | None] = mapped_column("ds_detalhe", String(200))
    NU_LATITUDE: Mapped[float | None] = mapped_column("nu_latitude", Numeric(9, 6, asdecimal=False))
    NU_LONGITUDE: Mapped[float | None] = mapped_column(
        "nu_longitude", Numeric(9, 6, asdecimal=False)
    )
    NU_PRECISAO_M: Mapped[float | None] = mapped_column(
        "nu_precisao_m", Numeric(9, 1, asdecimal=False)
    )
    DT_LOCALIZACAO: Mapped[datetime | None] = mapped_column(
        "dt_localizacao", DateTime(timezone=True)
    )

    # Preenchidos somente em sincronização.
    DS_LOTE: Mapped[str | None] = mapped_column("ds_lote", String(60))
    NU_RECEBIDOS: Mapped[int | None] = mapped_column("nu_recebidos", Integer)
    NU_GRAVADOS: Mapped[int | None] = mapped_column("nu_gravados", Integer)
    NU_IGNORADOS: Mapped[int | None] = mapped_column("nu_ignorados", Integer)
    NU_ERROS: Mapped[int | None] = mapped_column("nu_erros", Integer)

    DT_REGISTRO: Mapped[datetime] = mapped_column(
        "dt_registro", DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    usuario: Mapped[Usuario] = relationship(foreign_keys=[CO_USUARIO], lazy="joined")
    tipo_evento: Mapped[Dominio] = relationship(foreign_keys=[CO_TP_EVENTO], lazy="joined")
