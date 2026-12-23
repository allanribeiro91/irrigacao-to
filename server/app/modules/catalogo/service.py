import hashlib
import logging
import os
from datetime import datetime, timezone
from pathlib import Path
from uuid import uuid4

from boto3.exceptions import S3UploadFailedError
from botocore.exceptions import BotoCoreError, ClientError
from fastapi import HTTPException, UploadFile
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.enums import StatusAtivoInativoBloqueado
from app.core.storage import get_storage_service
from .model import CatalogoDado, CatalogoArquivo
from .schema import (CatalogoDadoCreate, CatalogoDadoUpdate,
                     CatalogoArquivoCreate, CatalogoArquivoUpdate)

logger = logging.getLogger(__name__)
ATIVO = StatusAtivoInativoBloqueado.ATIVO
INATIVO = StatusAtivoInativoBloqueado.INATIVO


class CatalogoDadoService:
    MAX_FILE_SIZE = 1024 ** 3
    CHUNK_SIZE = 1024 ** 2

    @staticmethod
    def _commit(db: Session, registro=None):
        try:
            db.commit()
        except IntegrityError as exc:
            db.rollback()
            raise HTTPException(409, 'Conflito de integridade no catálogo.') from exc
        except Exception:
            db.rollback()
            raise
        if registro is not None:
            db.refresh(registro)
        return registro

    @staticmethod
    def _auditoria(registro, usuario_id: int):
        registro.CO_USUARIO_ATUALIZACAO = usuario_id
        registro.DT_ATUALIZACAO = datetime.now(timezone.utc)

    # ========================================================
    # CONJUNTOS DE DADOS
    # ========================================================
    @staticmethod
    def get_by_id(db: Session, catalogo_id: int, bloquear: bool = False):
        stmt = select(CatalogoDado).where(
            CatalogoDado.CO_SEQ_CATALOGO == catalogo_id,
            CatalogoDado.ST_REGISTRO_ATIVO == ATIVO,
        )
        if bloquear:
            stmt = stmt.with_for_update()
        registro = db.scalar(stmt)
        if registro is None:
            raise HTTPException(404, 'Conjunto de dados não encontrado.')
        return registro

    @staticmethod
    def get_all(db: Session, offset: int = 0, limit: int = 50):
        return list(db.scalars(select(CatalogoDado).where(
            CatalogoDado.ST_REGISTRO_ATIVO == ATIVO,
        ).order_by(CatalogoDado.CO_SEQ_CATALOGO.desc()).offset(offset).limit(limit)).all())

    @staticmethod
    def create(db: Session, dados: CatalogoDadoCreate, usuario_id: int):
        registro = CatalogoDado(**dados.model_dump(), CO_USUARIO_REGISTRO=usuario_id,
                               CO_USUARIO_ATUALIZACAO=usuario_id, ST_REGISTRO_ATIVO=ATIVO)
        db.add(registro)
        return CatalogoDadoService._commit(db, registro)

    @staticmethod
    def update(db: Session, catalogo_id: int, dados: CatalogoDadoUpdate, usuario_id: int):
        registro = CatalogoDadoService.get_by_id(db, catalogo_id, bloquear=True)
        if dados.CO_IDENTIFICADOR != registro.CO_IDENTIFICADOR:
            raise HTTPException(400, 'O identificador do conjunto não pode ser alterado.')
        for campo, valor in dados.model_dump().items():
            setattr(registro, campo, valor)
        CatalogoDadoService._auditoria(registro, usuario_id)
        return CatalogoDadoService._commit(db, registro)

    @staticmethod
    def delete(db: Session, catalogo_id: int, usuario_id: int):
        registro = CatalogoDadoService.get_by_id(db, catalogo_id, bloquear=True)
        registro.ST_REGISTRO_ATIVO = INATIVO
        CatalogoDadoService._auditoria(registro, usuario_id)
        CatalogoDadoService._commit(db)

    # ========================================================
    # RUSTFS
    # ========================================================
    @staticmethod
    def _armazenar_arquivo(catalogo: CatalogoDado, identificador: str, arquivo: UploadFile,
                           esperado: CatalogoArquivo | None = None):
        nome = (arquivo.filename or '').replace('\\', '/').split('/')[-1].strip()
        formato = Path(nome).suffix.lower().lstrip('.')
        if not nome or len(nome) > 255 or not formato or len(formato) > 50:
            raise HTTPException(400, 'Nome ou extensão de arquivo inválidos.')
        content_type = arquivo.content_type or 'application/octet-stream'
        if len(content_type) > 255:
            raise HTTPException(400, 'Content-Type inválido.')
        sha256 = hashlib.sha256()
        tamanho = 0
        arquivo.file.seek(0)
        while chunk := arquivo.file.read(CatalogoDadoService.CHUNK_SIZE):
            tamanho += len(chunk)
            if tamanho > CatalogoDadoService.MAX_FILE_SIZE:
                raise HTTPException(413, 'O arquivo excede 1 GiB.')
            sha256.update(chunk)
        if not tamanho:
            raise HTTPException(400, 'Arquivo vazio.')
        checksum = sha256.hexdigest()
        # Arquivo pendente: o notebook já registrou o conteúdo esperado.
        if esperado is not None:
            if (checksum != esperado.DS_CHECKSUM
                    or tamanho != esperado.NU_TAMANHO_BYTES
                    or formato != esperado.NO_FORMATO.lower()
                    or nome != esperado.NO_ARQUIVO):
                raise HTTPException(422, 'O arquivo selecionado não corresponde ao arquivo catalogado (nome, formato, tamanho ou SHA-256).')
            # Preservar o MIME registrado pelo notebook, não o MIME do navegador.
            content_type = esperado.DS_CONTENT_TYPE
        storage = get_storage_service()
        # O adapter original usa um bucket fixo; não aceitar bucket do cliente.
        bucket_adapter = getattr(storage, 'bucket_name', None) or getattr(storage, 'bucket', None)
        bucket_adapter = bucket_adapter if isinstance(bucket_adapter, str) else None
        bucket_config = os.getenv('S3_BUCKET')
        if bucket_adapter and bucket_config and bucket_adapter != bucket_config:
            raise HTTPException(503, 'Bucket do catálogo diverge do adapter de armazenamento.')
        bucket = bucket_adapter or bucket_config
        if not bucket or len(bucket) > 255:
            raise HTTPException(503, 'Configure S3_BUCKET com o bucket utilizado pelo RustFS.')
        object_key = f'catalogo/{catalogo.CO_IDENTIFICADOR}/{identificador}/{uuid4().hex}.{formato}'
        try:
            storage.ensure_bucket()
            arquivo.file.seek(0)
            storage.upload_file(file=arquivo.file, object_key=object_key, content_type=content_type)
        except (BotoCoreError, ClientError, S3UploadFailedError) as exc:
            logger.exception('Falha no upload de %s', object_key)
            raise HTTPException(503, 'Não foi possível armazenar o arquivo.') from exc
        return dict(NO_ARQUIVO=nome, NO_FORMATO=formato, NO_BUCKET=bucket,
                    DS_OBJECT_KEY=object_key, NU_TAMANHO_BYTES=tamanho,
                    DS_CONTENT_TYPE=content_type, DS_CHECKSUM=checksum,
                    DT_UPLOAD=datetime.now(timezone.utc))

    # ========================================================
    # ARQUIVOS ASSOCIADOS
    # ========================================================
    @staticmethod
    def get_arquivos(db: Session, catalogo_id: int):
        CatalogoDadoService.get_by_id(db, catalogo_id)
        return list(db.scalars(select(CatalogoArquivo).where(
            CatalogoArquivo.CO_CATALOGO == catalogo_id,
            CatalogoArquivo.ST_REGISTRO_ATIVO == ATIVO,
        ).order_by(CatalogoArquivo.NU_ORDEM, CatalogoArquivo.CO_SEQ_CATALOGO_ARQUIVO)).all())

    @staticmethod
    def get_arquivo(db: Session, catalogo_id: int, arquivo_id: int, bloquear: bool = False):
        CatalogoDadoService.get_by_id(db, catalogo_id, bloquear=bloquear)
        stmt = select(CatalogoArquivo).where(
            CatalogoArquivo.CO_CATALOGO == catalogo_id,
            CatalogoArquivo.CO_SEQ_CATALOGO_ARQUIVO == arquivo_id,
            CatalogoArquivo.ST_REGISTRO_ATIVO == ATIVO,
        )
        if bloquear:
            stmt = stmt.with_for_update()
        registro = db.scalar(stmt)
        if registro is None:
            raise HTTPException(404, 'Arquivo não encontrado neste conjunto.')
        return registro

    @staticmethod
    def download_arquivo(
            db: Session,
            catalogo_id: int,
            arquivo_id: int,
        ):
            registro = CatalogoDadoService.get_arquivo(
                db,
                catalogo_id,
                arquivo_id,
            )

            # Verificar se o arquivo foi publicado.
            if (
                registro.DT_UPLOAD is None
                or not registro.NO_BUCKET
                or not registro.DS_OBJECT_KEY
            ):
                raise HTTPException(
                    status_code=409,
                    detail="O arquivo ainda não foi publicado.",
                )

            storage = get_storage_service()

            try:
                objeto = storage.download_file(
                    object_key=registro.DS_OBJECT_KEY,
                    bucket=registro.NO_BUCKET,
                )

            except ClientError as exc:
                error_code = str(
                    exc.response.get("Error", {}).get("Code", "")
                )

                if error_code in (
                    "404",
                    "NoSuchKey",
                    "NoSuchBucket",
                    "NotFound",
                ):
                    raise HTTPException(
                        status_code=404,
                        detail="Arquivo não encontrado no armazenamento.",
                    ) from exc

                logger.exception(
                    "Falha no download do arquivo %s",
                    registro.DS_OBJECT_KEY,
                )

                raise HTTPException(
                    status_code=503,
                    detail="Não foi possível recuperar o arquivo.",
                ) from exc

            except BotoCoreError as exc:
                logger.exception(
                    "Falha na comunicação com o armazenamento.",
                )

                raise HTTPException(
                    status_code=503,
                    detail="Serviço de armazenamento indisponível.",
                ) from exc

            return {
                "nome": registro.NO_ARQUIVO,
                "content_type": (
                    registro.DS_CONTENT_TYPE
                    or "application/octet-stream"
                ),
                "tamanho": objeto["ContentLength"],
                "body": objeto["Body"],
            }

    @staticmethod
    def stream_arquivo(body):
        try:
            yield from body.iter_chunks(
                chunk_size=CatalogoDadoService.CHUNK_SIZE,
            )
        finally:
            body.close()

    @staticmethod
    def create_arquivo(db: Session, catalogo_id: int, dados: CatalogoArquivoCreate,
                       usuario_id: int, arquivo: UploadFile):
        try:
            catalogo = CatalogoDadoService.get_by_id(db, catalogo_id, bloquear=True)
            existente = db.scalar(select(CatalogoArquivo.CO_SEQ_CATALOGO_ARQUIVO).where(
                CatalogoArquivo.CO_CATALOGO == catalogo_id,
                CatalogoArquivo.CO_IDENTIFICADOR == dados.CO_IDENTIFICADOR,
            ))
            if existente is not None:
                raise HTTPException(409, 'Identificador de arquivo já cadastrado, inclusive inativos.')
            armazenamento = CatalogoDadoService._armazenar_arquivo(catalogo, dados.CO_IDENTIFICADOR, arquivo)
            registro = CatalogoArquivo(**dados.model_dump(), **armazenamento, CO_CATALOGO=catalogo_id,
                                      CO_USUARIO_REGISTRO=usuario_id, CO_USUARIO_ATUALIZACAO=usuario_id,
                                      ST_REGISTRO_ATIVO=ATIVO)
            db.add(registro)
            return CatalogoDadoService._commit(db, registro)
        except Exception:
            db.rollback()
            raise

    @staticmethod
    def update_arquivo(db: Session, catalogo_id: int, arquivo_id: int, dados: CatalogoArquivoUpdate,
                       usuario_id: int, arquivo: UploadFile | None = None):
        try:
            registro = CatalogoDadoService.get_arquivo(db, catalogo_id, arquivo_id, bloquear=True)
            if dados.CO_IDENTIFICADOR != registro.CO_IDENTIFICADOR:
                raise HTTPException(400, 'O identificador do arquivo não pode ser alterado.')
            valores = dados.model_dump()
            if arquivo is not None:
                valores.update(CatalogoDadoService._armazenar_arquivo(
                    registro.catalogo, registro.CO_IDENTIFICADOR, arquivo,
                    esperado=registro if registro.DT_UPLOAD is None else None,
                ))
            for campo, valor in valores.items():
                setattr(registro, campo, valor)
            CatalogoDadoService._auditoria(registro, usuario_id)
            return CatalogoDadoService._commit(db, registro)
        except Exception:
            db.rollback()
            raise

    @staticmethod
    def publicar_arquivo(db: Session, catalogo_id: int, arquivo_id: int,
                         usuario_id: int, arquivo: UploadFile):
        try:
            registro = CatalogoDadoService.get_arquivo(db, catalogo_id, arquivo_id, bloquear=True)
            if registro.DT_UPLOAD is not None:
                raise HTTPException(409, 'Arquivo já publicado. Utilize a edição para substituí-lo.')
            armazenamento = CatalogoDadoService._armazenar_arquivo(
                registro.catalogo, registro.CO_IDENTIFICADOR, arquivo, esperado=registro,
            )
            for campo, valor in armazenamento.items():
                setattr(registro, campo, valor)
            CatalogoDadoService._auditoria(registro, usuario_id)
            return CatalogoDadoService._commit(db, registro)
        except Exception:
            db.rollback()
            raise

    @staticmethod
    def delete_arquivo(db: Session, catalogo_id: int, arquivo_id: int, usuario_id: int):
        registro = CatalogoDadoService.get_arquivo(db, catalogo_id, arquivo_id, bloquear=True)
        registro.ST_REGISTRO_ATIVO = INATIVO
        CatalogoDadoService._auditoria(registro, usuario_id)
        CatalogoDadoService._commit(db)
