import hashlib
import logging
from datetime import datetime, timezone
from pathlib import Path
from uuid import uuid4

from boto3.exceptions import S3UploadFailedError
from botocore.exceptions import BotoCoreError, ClientError
from fastapi import HTTPException, UploadFile, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.enums import StatusAtivoInativoBloqueado
from app.core.storage import get_storage_service

from .model import CatalogoDado
from .schema import CatalogoDadoCreate, CatalogoDadoUpdate
from app.modules.catalogo_tratado.model import CatalogoDadoTratado


logger = logging.getLogger(__name__)


class CatalogoDadoService:

    # Limite inicial de 1 GB
    MAX_FILE_SIZE = 1024 * 1024 * 1024

    # Tamanho dos blocos utilizados na leitura
    CHUNK_SIZE = 1024 * 1024

    # ========================================================
    # ARMAZENAMENTO DO ARQUIVO
    # ========================================================

    @staticmethod
    def _armazenar_arquivo(
        catalogo: CatalogoDado,
        arquivo: UploadFile,
    ) -> None:

        nome_arquivo = (
            arquivo.filename or ""
        ).replace("\\", "/").split("/")[-1].strip()

        if not nome_arquivo or len(nome_arquivo) > 255:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Nome de arquivo inválido.",
            )

        # Calcula tamanho e hash sem carregar todo
        # o conteúdo do arquivo na memória.
        sha256 = hashlib.sha256()
        tamanho = 0

        arquivo.file.seek(0)

        while chunk := arquivo.file.read(
            CatalogoDadoService.CHUNK_SIZE
        ):
            tamanho += len(chunk)

            if tamanho > CatalogoDadoService.MAX_FILE_SIZE:
                raise HTTPException(
                    status_code=413,
                    detail="O arquivo excede o tamanho máximo permitido.",
                )

            sha256.update(chunk)

        if tamanho == 0:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="O arquivo enviado está vazio.",
            )

        checksum = sha256.hexdigest()

        extensao = Path(nome_arquivo).suffix.lower()

        content_type = (
            arquivo.content_type
            or "application/octet-stream"
        )

        if len(content_type) > 255:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Content-Type inválido.",
            )

        object_key = (
            f"catalogo/"
            f"{catalogo.CO_SEQ_CATALOGO_DADO}/"
            f"{uuid4().hex}{extensao}"
        )

        storage = get_storage_service()

        try:
            storage.ensure_bucket()

            arquivo.file.seek(0)

            storage.upload_file(
                file=arquivo.file,
                object_key=object_key,
                content_type=content_type,
            )

        except (
            BotoCoreError,
            ClientError,
            S3UploadFailedError,
        ) as exc:

            logger.exception(
                "Falha ao armazenar objeto %s",
                object_key,
            )

            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Não foi possível armazenar o arquivo.",
            ) from exc

        # Atualiza a referência somente após
        # o armazenamento bem-sucedido.
        catalogo.NO_ARQUIVO = nome_arquivo
        catalogo.DS_OBJECT_KEY = object_key
        catalogo.NU_TAMANHO_BYTES = tamanho
        catalogo.DS_CONTENT_TYPE = content_type
        catalogo.DS_CHECKSUM = checksum
        catalogo.DT_UPLOAD = datetime.now(timezone.utc)

    # ========================================================
    # REMOÇÃO DA REFERÊNCIA
    # ========================================================

    @staticmethod
    def _limpar_referencia_arquivo(
        catalogo: CatalogoDado,
    ) -> None:

        catalogo.NO_ARQUIVO = None
        catalogo.DS_OBJECT_KEY = None
        catalogo.NU_TAMANHO_BYTES = None
        catalogo.DS_CONTENT_TYPE = None
        catalogo.DS_CHECKSUM = None
        catalogo.DT_UPLOAD = None

    # ========================================================
    # CREATE
    # ========================================================

    @staticmethod
    def create(
        db: Session,
        dados: CatalogoDadoCreate,
        usuario_id: int,
        arquivo: UploadFile | None = None,
    ) -> CatalogoDado:

        try:
            catalogo = CatalogoDado(
                **dados.model_dump(),
                CO_USUARIO_REGISTRO=usuario_id,
                CO_USUARIO_ATUALIZACAO=usuario_id,
                ST_REGISTRO_ATIVO=(
                    StatusAtivoInativoBloqueado.ATIVO
                ),
            )

            db.add(catalogo)

            # Gera o ID sem confirmar a transação.
            db.flush()

            if arquivo is not None:
                CatalogoDadoService._armazenar_arquivo(
                    catalogo=catalogo,
                    arquivo=arquivo,
                )

            db.commit()

        except Exception:
            db.rollback()
            raise

        db.refresh(catalogo)

        return catalogo

    # ========================================================
    # UPDATE
    # ========================================================

    @staticmethod
    def update(
        db: Session,
        catalogo_id: int,
        dados: CatalogoDadoUpdate,
        usuario_id: int,
        arquivo: UploadFile | None = None,
        remover_arquivo: bool = False,
    ) -> CatalogoDado:

        if arquivo is not None and remover_arquivo:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=(
                    "Não é possível enviar e remover "
                    "um arquivo na mesma operação."
                ),
            )

        try:
            catalogo = db.scalar(
                select(CatalogoDado)
                .where(
                    CatalogoDado.CO_SEQ_CATALOGO_DADO
                    == catalogo_id
                )
                .with_for_update()
            )

            if catalogo is None:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail=(
                        "Registro do catálogo de dados "
                        "não encontrado."
                    ),
                )

            if (
                catalogo.ST_REGISTRO_ATIVO
                != StatusAtivoInativoBloqueado.ATIVO
            ):
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=(
                        "Registros inativos não podem "
                        "ser atualizados."
                    ),
                )

            # Atualização dos metadados.
            for campo, valor in dados.model_dump().items():
                setattr(catalogo, campo, valor)

            # Substituição do arquivo.
            if arquivo is not None:
                CatalogoDadoService._armazenar_arquivo(
                    catalogo=catalogo,
                    arquivo=arquivo,
                )

            # Remoção apenas da referência.
            elif remover_arquivo:
                CatalogoDadoService._limpar_referencia_arquivo(
                    catalogo=catalogo,
                )

            # Se nenhuma dessas opções for informada,
            # o arquivo atual será mantido.

            catalogo.CO_USUARIO_ATUALIZACAO = usuario_id
            catalogo.DT_ATUALIZACAO = datetime.now(
                timezone.utc
            )

            db.commit()

        except Exception:
            db.rollback()
            raise

        db.refresh(catalogo)

        return catalogo

    # ========================================================
    # DELETE
    # ========================================================

    @staticmethod
    def delete(
        db: Session,
        catalogo_id: int,
        usuario_id: int,
    ) -> None:

        try:
            catalogo = db.scalar(
                select(CatalogoDado)
                .where(
                    CatalogoDado.CO_SEQ_CATALOGO_DADO
                    == catalogo_id
                )
                .with_for_update()
            )

            if catalogo is None:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail=(
                        "Registro do catálogo de dados "
                        "não encontrado."
                    ),
                )

            if (
                catalogo.ST_REGISTRO_ATIVO
                != StatusAtivoInativoBloqueado.ATIVO
            ):
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Registro já está inativo.",
                )

            # Remove a referência, mas preserva
            # o arquivo original no RustFS.
            CatalogoDadoService._limpar_referencia_arquivo(
                catalogo=catalogo,
            )

            catalogo.ST_REGISTRO_ATIVO = (
                StatusAtivoInativoBloqueado.INATIVO
            )

            catalogo.CO_USUARIO_ATUALIZACAO = usuario_id
            catalogo.DT_ATUALIZACAO = datetime.now(
                timezone.utc
            )

            db.commit()

        except Exception:
            db.rollback()
            raise

    # ========================================================
    # GET ALL
    # ========================================================

    @staticmethod
    def get_all(
        db: Session,
        offset: int = 0,
        limit: int = 50,
    ) -> list[CatalogoDado]:

        stmt = (
            select(CatalogoDado)
            .where(
                CatalogoDado.ST_REGISTRO_ATIVO
                == StatusAtivoInativoBloqueado.ATIVO
            )
            .order_by(
                CatalogoDado.CO_SEQ_CATALOGO_DADO.desc()
            )
            .offset(offset)
            .limit(limit)
        )

        return list(db.scalars(stmt).all())

    # ========================================================
    # GET BY ID
    # ========================================================

    @staticmethod
    def get_by_id(
        db: Session,
        catalogo_id: int,
    ) -> CatalogoDado:

        catalogo = db.scalar(
            select(CatalogoDado).where(
                CatalogoDado.CO_SEQ_CATALOGO_DADO
                == catalogo_id,
                CatalogoDado.ST_REGISTRO_ATIVO
                == StatusAtivoInativoBloqueado.ATIVO,
            )
        )

        if catalogo is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Registro do catálogo não encontrado.",
            )

        return catalogo