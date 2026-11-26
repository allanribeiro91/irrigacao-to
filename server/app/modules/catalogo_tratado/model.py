from datetime import datetime
from typing import Any

from sqlalchemy import (
    BigInteger,
    DateTime,
    ForeignKey,
    Identity,
    Integer,
    String,
    Text,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


class CatalogoDadoTratado(Base):

    __tablename__ = "tb_catalogo_dado_tratado"

    __table_args__ = {
        "schema": "scportaldados",
    }

    # ========================================================
    # IDENTIFICAÇÃO
    # ========================================================

    CO_SEQ_CATALOGO_DADO_TRATADO: Mapped[int] = mapped_column(
        "co_seq_catalogo_dado_tratado",
        BigInteger,
        Identity(),
        primary_key=True,
    )

    # ========================================================
    # RELACIONAMENTO E CLASSIFICAÇÃO
    # ========================================================

    CO_CATALOGO_DADO: Mapped[int] = mapped_column(
        "co_catalogo_dado",
        BigInteger,
        ForeignKey(
            "scportaldados.tb_catalogo_dado.co_seq_catalogo_dado",
            onupdate="RESTRICT",
            ondelete="RESTRICT",
        ),
        nullable=False,
    )

    CO_TP_TRATAMENTO: Mapped[int] = mapped_column(
        "co_tp_tratamento",
        BigInteger,
        nullable=False,
    )

    # ========================================================
    # ARQUIVO DE ORIGEM
    # ========================================================

    DS_OBJECT_KEY_ORIGEM: Mapped[str] = mapped_column(
        "ds_object_key_origem",
        Text,
        nullable=False,
    )

    DS_CHECKSUM_ORIGEM: Mapped[str] = mapped_column(
        "ds_checksum_origem",
        String(64),
        nullable=False,
    )

    # ========================================================
    # ARMAZENAMENTO DO ARQUIVO TRATADO
    # ========================================================

    NO_FORMATO: Mapped[str] = mapped_column(
        "no_formato",
        String(50),
        nullable=False,
    )

    NO_ARQUIVO: Mapped[str] = mapped_column(
        "no_arquivo",
        String(255),
        nullable=False,
    )

    DS_OBJECT_KEY: Mapped[str] = mapped_column(
        "ds_object_key",
        Text,
        nullable=False,
        unique=True,
    )

    NU_TAMANHO_BYTES: Mapped[int] = mapped_column(
        "nu_tamanho_bytes",
        BigInteger,
        nullable=False,
    )

    DS_CONTENT_TYPE: Mapped[str] = mapped_column(
        "ds_content_type",
        String(255),
        nullable=False,
    )

    DS_CHECKSUM: Mapped[str] = mapped_column(
        "ds_checksum",
        String(64),
        nullable=False,
    )

    # ========================================================
    # INFORMAÇÕES DO TRATAMENTO
    # ========================================================

    DS_METADADOS: Mapped[dict[str, Any] | None] = mapped_column(
        "ds_metadados",
        JSONB(none_as_null=True),
        nullable=True,
    )

    DT_TRATAMENTO: Mapped[datetime] = mapped_column(
        "dt_tratamento",
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )

    # ========================================================
    # AUDITORIA
    # ========================================================

    DT_REGISTRO: Mapped[datetime] = mapped_column(
        "dt_registro",
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )

    CO_USUARIO_REGISTRO: Mapped[int] = mapped_column(
        "co_usuario_registro",
        BigInteger,
        ForeignKey(
            "scportaldados.tb_usuario.co_seq_usuario",
            onupdate="RESTRICT",
            ondelete="RESTRICT",
        ),
        nullable=False,
    )

    DT_ATUALIZACAO: Mapped[datetime] = mapped_column(
        "dt_atualizacao",
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )

    CO_USUARIO_ATUALIZACAO: Mapped[int] = mapped_column(
        "co_usuario_atualizacao",
        BigInteger,
        ForeignKey(
            "scportaldados.tb_usuario.co_seq_usuario",
            onupdate="RESTRICT",
            ondelete="RESTRICT",
        ),
        nullable=False,
    )

    DS_OBSERVACOES: Mapped[str | None] = mapped_column(
        "ds_observacoes",
        Text,
        nullable=True,
    )

    ST_REGISTRO_ATIVO: Mapped[int] = mapped_column(
        "st_registro_ativo",
        Integer,
        nullable=False,
        server_default=text("6"),
    )

    # ========================================================
    # RELACIONAMENTOS
    # ========================================================

    catalogo_dado = relationship(
        "CatalogoDado",
        back_populates="dados_tratados",
        foreign_keys=[CO_CATALOGO_DADO],
    )