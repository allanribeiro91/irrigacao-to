"""Sincronização das coletas em campo e consulta pelo portal.

POLÍTICA DE CONFLITO
    Chave canônica: DS_CLIENT_UUID, gerado no aparelho.
    Comparação por (NU_VERSAO, DT_COLETA), ambos vindos do aparelho:
      - registro inexistente  -> grava                  (Sincronizado)
      - par enviado maior     -> substitui o conteúdo   (Atualizado)
      - par enviado igual     -> nada muda, é reenvio   (Ignorado por duplicidade)
      - par enviado menor     -> mantém o do servidor   (Conflito descartado)
    A ordem de chegada não importa: o coletor pode sincronizar na sexta o que
    preencheu na segunda.

ISOLAMENTO
    Cada registro do lote roda em um savepoint: um registro inválido volta como
    Erro, com o motivo, e os demais são gravados normalmente.
"""

import hashlib
import logging
from collections import defaultdict
from datetime import UTC, datetime
from pathlib import Path
from uuid import uuid4

from boto3.exceptions import S3UploadFailedError
from botocore.exceptions import BotoCoreError, ClientError
from fastapi import HTTPException, UploadFile, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.enums import (
    EventoAcessoAplicativo,
    StatusAtivoInativoBloqueado,
    StatusEnvioAnexo,
    StatusSincronizacaoColeta,
    TipoMidia,
)
from app.core.storage import get_storage_service
from app.modules.coleta.autenticacao.service import (
    ContextoDispositivo,
    registrar_acesso,
    registrar_sincronizacao,
)
from app.modules.coleta.formulario.service import ColetaFormularioService
from app.modules.coleta.formulario.validador import RespostaInvalidaError, validar_resposta
from app.modules.usuario.model import Usuario

from .model import Coleta, ColetaAnexo
from .schema import (
    AnexoColetaRequest,
    AnexoPendenteResponse,
    ColetaAnexoResponse,
    ColetaConfirmadaResponse,
    ColetaDetalheResponse,
    ColetaResponse,
    EnvioAnexoResponse,
    FormularioDesatualizadoResponse,
    LoteColetaRequest,
    LoteColetaResponse,
    RegistroColetaRequest,
    ResultadoRegistroResponse,
    StatusSincronizacaoResponse,
)

logger = logging.getLogger(__name__)

TIPOS_ACESSO_TOTAL = {"Administrador", "Master"}
ATIVO = StatusAtivoInativoBloqueado.ATIVO
INATIVO = StatusAtivoInativoBloqueado.INATIVO


def _agora() -> datetime:
    return datetime.now(UTC)


def _utc(valor: datetime | None) -> datetime | None:
    if valor is None:
        return None
    return valor.replace(tzinfo=UTC) if valor.tzinfo is None else valor.astimezone(UTC)


def _ve_todas(usuario: Usuario) -> bool:
    return usuario.tipo_usuario.no_dominio in TIPOS_ACESSO_TOTAL


class ColetaService:
    CHUNK_SIZE = 1024 * 1024

    # ========================================================
    # ANEXOS DECLARADOS NO LOTE
    # ========================================================

    @staticmethod
    def caminho_upload(coleta_id: int) -> str:
        return f"{settings.api_v1_prefix}/coleta/sincronizacao/coletas/{coleta_id}/anexos"

    @staticmethod
    def _anexo_pendente(anexo: ColetaAnexo) -> AnexoPendenteResponse:
        return AnexoPendenteResponse(
            CO_SEQ_COLETA_ANEXO=anexo.CO_SEQ_COLETA_ANEXO,
            DS_CLIENT_UUID=anexo.DS_CLIENT_UUID,
            CO_TP_MIDIA=anexo.CO_TP_MIDIA,
            CO_ST_ENVIO=anexo.CO_ST_ENVIO,
            DS_CAMINHO_UPLOAD=ColetaService.caminho_upload(anexo.CO_COLETA),
        )

    @staticmethod
    def _sincronizar_anexos(
        db: Session,
        coleta: Coleta,
        metadados: list[AnexoColetaRequest],
        usuario_id: int,
    ) -> list[ColetaAnexo]:
        """Grava os metadados de mídia de forma idempotente. O arquivo não trafega aqui."""
        resultado: list[ColetaAnexo] = []

        for meta in metadados:
            anexo = db.scalar(
                select(ColetaAnexo).where(ColetaAnexo.DS_CLIENT_UUID == meta.DS_CLIENT_UUID)
            )

            if anexo is None:
                anexo = ColetaAnexo(
                    DS_CLIENT_UUID=meta.DS_CLIENT_UUID,
                    CO_COLETA=coleta.CO_SEQ_COLETA,
                    CO_USUARIO=usuario_id,
                    CO_TP_MIDIA=meta.CO_TP_MIDIA,
                    NO_ARQUIVO=meta.NO_ARQUIVO,
                    DS_CONTENT_TYPE=meta.DS_CONTENT_TYPE,
                    NU_TAMANHO_BYTES=meta.NU_TAMANHO_BYTES,
                    DT_COLETA=meta.DT_COLETA or coleta.DT_COLETA,
                    CO_ST_ENVIO=StatusEnvioAnexo.PENDENTE,
                    NU_TENTATIVAS=0,
                    CO_USUARIO_REGISTRO=usuario_id,
                    CO_USUARIO_ATUALIZACAO=usuario_id,
                    ST_REGISTRO_ATIVO=ATIVO,
                )
                db.add(anexo)

            elif anexo.CO_COLETA != coleta.CO_SEQ_COLETA:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail=f"O anexo '{meta.DS_CLIENT_UUID}' pertence a outra coleta.",
                )

            elif anexo.CO_ST_ENVIO != StatusEnvioAnexo.CONCLUIDO:
                anexo.CO_TP_MIDIA = meta.CO_TP_MIDIA
                anexo.NO_ARQUIVO = meta.NO_ARQUIVO or anexo.NO_ARQUIVO
                anexo.DS_CONTENT_TYPE = meta.DS_CONTENT_TYPE or anexo.DS_CONTENT_TYPE
                anexo.NU_TAMANHO_BYTES = meta.NU_TAMANHO_BYTES or anexo.NU_TAMANHO_BYTES
                anexo.CO_USUARIO_ATUALIZACAO = usuario_id
                anexo.DT_ATUALIZACAO = _agora()

            db.flush()
            resultado.append(anexo)

        return resultado

    # ========================================================
    # REGISTRO DO LOTE
    # ========================================================

    @staticmethod
    def _comparar(registro: RegistroColetaRequest, coleta: Coleta) -> int:
        """-1 = servidor mais novo, 0 = igual, 1 = aparelho mais novo."""
        atual = (coleta.NU_VERSAO, _utc(coleta.DT_COLETA))
        novo = (registro.NU_VERSAO, _utc(registro.DT_COLETA))
        if novo > atual:
            return 1
        if novo == atual:
            return 0
        return -1

    @staticmethod
    def _processar_registro(
        db: Session,
        contexto: ContextoDispositivo,
        registro: RegistroColetaRequest,
        lote: str,
    ) -> ResultadoRegistroResponse:
        usuario = contexto.usuario
        usuario_id = usuario.co_seq_usuario
        agora = _agora()

        resolucao = ColetaFormularioService.resolver_para_coleta(
            db=db,
            codigo=registro.DS_CODIGO_FORMULARIO,
            numero=registro.NU_VERSAO_FORMULARIO,
            usuario=usuario,
        )
        validar_resposta(
            resolucao.versao.DS_ESTRUTURA,
            registro.DS_RESPOSTAS,
            anexos={anexo.DS_CLIENT_UUID for anexo in registro.ANEXOS},
        )
        aviso = {
            "ST_FORMULARIO_DESATUALIZADO": not resolucao.vigente,
            "NU_VERSAO_VIGENTE": resolucao.versao_vigente,
        }

        coleta = db.scalar(
            select(Coleta)
            .where(Coleta.DS_CLIENT_UUID == registro.DS_CLIENT_UUID)
            .with_for_update(of=Coleta)
        )

        # Primeira chegada
        if coleta is None:
            coleta = Coleta(
                DS_CLIENT_UUID=registro.DS_CLIENT_UUID,
                CO_USUARIO=usuario_id,
                CO_SESSAO_DISPOSITIVO=contexto.sessao.CO_SEQ_SESSAO_DISPOSITIVO,
                DS_DISPOSITIVO=contexto.sessao.DS_DISPOSITIVO,
                DS_LOTE=lote,
                CO_FORMULARIO_VERSAO=resolucao.versao.CO_SEQ_FORMULARIO_VERSAO,
                DS_CODIGO_FORMULARIO=resolucao.formulario.DS_CODIGO,
                NU_VERSAO_FORMULARIO=resolucao.versao.NU_VERSAO,
                DS_RESPOSTAS=registro.DS_RESPOSTAS,
                DT_COLETA=registro.DT_COLETA,
                NU_LATITUDE=registro.NU_LATITUDE,
                NU_LONGITUDE=registro.NU_LONGITUDE,
                NU_PRECISAO_GPS=registro.NU_PRECISAO_GPS,
                NU_VERSAO=registro.NU_VERSAO,
                CO_ST_SINCRONIZACAO=StatusSincronizacaoColeta.SINCRONIZADO,
                DT_SINCRONIZACAO=agora,
                CO_USUARIO_REGISTRO=usuario_id,
                CO_USUARIO_ATUALIZACAO=usuario_id,
                ST_REGISTRO_ATIVO=ATIVO,
            )
            db.add(coleta)
            db.flush()

            anexos = ColetaService._sincronizar_anexos(db, coleta, registro.ANEXOS, usuario_id)
            return ResultadoRegistroResponse(
                DS_CLIENT_UUID=coleta.DS_CLIENT_UUID,
                CO_ST_SINCRONIZACAO=StatusSincronizacaoColeta.SINCRONIZADO,
                CO_SEQ_COLETA=coleta.CO_SEQ_COLETA,
                NU_VERSAO_SERVIDOR=coleta.NU_VERSAO,
                ANEXOS_PENDENTES=[ColetaService._anexo_pendente(a) for a in anexos],
                **aviso,
            )

        if coleta.CO_USUARIO != usuario_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="O registro pertence a outro usuário.",
            )

        comparacao = ColetaService._comparar(registro, coleta)
        mensagem = None

        if comparacao == 1:
            coleta.CO_FORMULARIO_VERSAO = resolucao.versao.CO_SEQ_FORMULARIO_VERSAO
            coleta.DS_CODIGO_FORMULARIO = resolucao.formulario.DS_CODIGO
            coleta.NU_VERSAO_FORMULARIO = resolucao.versao.NU_VERSAO
            coleta.DS_RESPOSTAS = registro.DS_RESPOSTAS
            coleta.DT_COLETA = registro.DT_COLETA
            coleta.NU_LATITUDE = registro.NU_LATITUDE
            coleta.NU_LONGITUDE = registro.NU_LONGITUDE
            coleta.NU_PRECISAO_GPS = registro.NU_PRECISAO_GPS
            coleta.NU_VERSAO = registro.NU_VERSAO
            coleta.CO_SESSAO_DISPOSITIVO = contexto.sessao.CO_SEQ_SESSAO_DISPOSITIVO
            coleta.DS_LOTE = lote
            coleta.CO_ST_SINCRONIZACAO = StatusSincronizacaoColeta.ATUALIZADO
            coleta.DT_SINCRONIZACAO = agora
            coleta.ST_REGISTRO_ATIVO = ATIVO
            coleta.CO_USUARIO_ATUALIZACAO = usuario_id
            coleta.DT_ATUALIZACAO = agora
            situacao = StatusSincronizacaoColeta.ATUALIZADO

        elif comparacao == 0:
            # Reenvio idêntico (a rede caiu antes da confirmação).
            coleta.DT_SINCRONIZACAO = coleta.DT_SINCRONIZACAO or agora
            situacao = StatusSincronizacaoColeta.IGNORADO_DUPLICADO

        else:
            situacao = StatusSincronizacaoColeta.CONFLITO_DESCARTADO
            mensagem = "A versão enviada é mais antiga que a do servidor; nada foi alterado."

        db.flush()
        anexos = ColetaService._sincronizar_anexos(db, coleta, registro.ANEXOS, usuario_id)

        return ResultadoRegistroResponse(
            DS_CLIENT_UUID=coleta.DS_CLIENT_UUID,
            CO_ST_SINCRONIZACAO=situacao,
            CO_SEQ_COLETA=coleta.CO_SEQ_COLETA,
            NU_VERSAO_SERVIDOR=coleta.NU_VERSAO,
            DS_MENSAGEM=mensagem,
            ANEXOS_PENDENTES=[
                ColetaService._anexo_pendente(a)
                for a in anexos
                if a.CO_ST_ENVIO != StatusEnvioAnexo.CONCLUIDO
            ],
            **aviso,
        )

    # ========================================================
    # LOTE
    # ========================================================

    @staticmethod
    def receber_lote(
        db: Session,
        contexto: ContextoDispositivo,
        dados: LoteColetaRequest,
        ip: str | None = None,
    ) -> LoteColetaResponse:
        lote = dados.DS_LOTE or uuid4().hex
        resultados: list[ResultadoRegistroResponse] = []
        vistos: set[str] = set()

        for registro in dados.REGISTROS:
            if registro.DS_CLIENT_UUID in vistos:
                resultados.append(
                    ResultadoRegistroResponse(
                        DS_CLIENT_UUID=registro.DS_CLIENT_UUID,
                        CO_ST_SINCRONIZACAO=StatusSincronizacaoColeta.IGNORADO_DUPLICADO,
                        DS_MENSAGEM="DS_CLIENT_UUID repetido dentro do mesmo lote.",
                    )
                )
                continue
            vistos.add(registro.DS_CLIENT_UUID)

            savepoint = db.begin_nested()
            try:
                resultado = ColetaService._processar_registro(db, contexto, registro, lote)
                savepoint.commit()

            except RespostaInvalidaError as exc:
                savepoint.rollback()
                resultado = ResultadoRegistroResponse(
                    DS_CLIENT_UUID=registro.DS_CLIENT_UUID,
                    CO_ST_SINCRONIZACAO=StatusSincronizacaoColeta.ERRO,
                    DS_MENSAGEM=exc.mensagem,
                    DS_ERROS=exc.campos or None,
                )

            except HTTPException as exc:
                savepoint.rollback()
                resultado = ResultadoRegistroResponse(
                    DS_CLIENT_UUID=registro.DS_CLIENT_UUID,
                    CO_ST_SINCRONIZACAO=StatusSincronizacaoColeta.ERRO,
                    DS_MENSAGEM=str(exc.detail),
                )

            except Exception as exc:  # noqa: BLE001 - isolamento por registro é proposital
                savepoint.rollback()
                logger.exception("Falha ao processar a coleta %s", registro.DS_CLIENT_UUID)
                resultado = ResultadoRegistroResponse(
                    DS_CLIENT_UUID=registro.DS_CLIENT_UUID,
                    CO_ST_SINCRONIZACAO=StatusSincronizacaoColeta.ERRO,
                    DS_MENSAGEM=f"Falha ao processar o registro: {type(exc).__name__}",
                )

            resultados.append(resultado)

        def contar(situacao: StatusSincronizacaoColeta) -> int:
            return sum(1 for r in resultados if r.CO_ST_SINCRONIZACAO == situacao)

        registrar_sincronizacao(contexto.sessao)
        registrar_acesso(
            db,
            EventoAcessoAplicativo.SINCRONIZACAO,
            contexto.usuario.co_seq_usuario,
            sessao=contexto.sessao,
            ip=ip,
            localizacao=dados.LOCALIZACAO,
            DS_LOTE=lote[:60],
            NU_RECEBIDOS=len(dados.REGISTROS),
            NU_GRAVADOS=contar(StatusSincronizacaoColeta.SINCRONIZADO)
            + contar(StatusSincronizacaoColeta.ATUALIZADO),
            NU_IGNORADOS=contar(StatusSincronizacaoColeta.IGNORADO_DUPLICADO)
            + contar(StatusSincronizacaoColeta.CONFLITO_DESCARTADO),
            NU_ERROS=contar(StatusSincronizacaoColeta.ERRO),
        )
        db.commit()

        return LoteColetaResponse(
            DS_LOTE=lote,
            NU_RECEBIDOS=len(dados.REGISTROS),
            NU_CRIADOS=contar(StatusSincronizacaoColeta.SINCRONIZADO),
            NU_ATUALIZADOS=contar(StatusSincronizacaoColeta.ATUALIZADO),
            NU_IGNORADOS=contar(StatusSincronizacaoColeta.IGNORADO_DUPLICADO),
            NU_CONFLITOS=contar(StatusSincronizacaoColeta.CONFLITO_DESCARTADO),
            NU_ERROS=contar(StatusSincronizacaoColeta.ERRO),
            DT_SINCRONIZACAO=_agora(),
            FORMULARIOS_DESATUALIZADOS=ColetaService._formularios_desatualizados(
                dados.REGISTROS, resultados
            ),
            RESULTADOS=resultados,
        )

    @staticmethod
    def _formularios_desatualizados(
        registros: list[RegistroColetaRequest],
        resultados: list[ResultadoRegistroResponse],
    ) -> list[FormularioDesatualizadoResponse]:
        """Consolida o aviso de atualização por (formulário, versão enviada)."""
        por_uuid = {r.DS_CLIENT_UUID: r for r in registros}
        contagem: dict[tuple[str, int], list[int | None]] = defaultdict(list)

        for resultado in resultados:
            if not resultado.ST_FORMULARIO_DESATUALIZADO:
                continue
            registro = por_uuid[resultado.DS_CLIENT_UUID]
            chave = (registro.DS_CODIGO_FORMULARIO, registro.NU_VERSAO_FORMULARIO)
            contagem[chave].append(resultado.NU_VERSAO_VIGENTE)

        return [
            FormularioDesatualizadoResponse(
                DS_CODIGO_FORMULARIO=codigo,
                NU_VERSAO_ENVIADA=versao,
                NU_VERSAO_VIGENTE=next((v for v in vigentes if v is not None), None),
                NU_REGISTROS=len(vigentes),
            )
            for (codigo, versao), vigentes in sorted(contagem.items())
        ]

    # ========================================================
    # STATUS DO APARELHO
    # ========================================================

    @staticmethod
    def status_sincronizacao(
        db: Session,
        contexto: ContextoDispositivo,
        offset: int = 0,
        limit: int = 100,
        desde: datetime | None = None,
    ) -> StatusSincronizacaoResponse:
        """O que o servidor já confirmou; o aplicativo só limpa a fila local com base nisto."""
        usuario_id = contexto.usuario.co_seq_usuario
        dispositivo = contexto.sessao.DS_DISPOSITIVO

        filtros = [
            Coleta.CO_USUARIO == usuario_id,
            Coleta.DS_DISPOSITIVO == dispositivo,
            Coleta.ST_REGISTRO_ATIVO == ATIVO,
            Coleta.DT_SINCRONIZACAO.is_not(None),
        ]
        if desde is not None:
            filtros.append(Coleta.DT_SINCRONIZACAO >= _utc(desde))

        total = db.scalar(select(func.count()).select_from(Coleta).where(*filtros)) or 0
        coletas = db.scalars(
            select(Coleta)
            .where(*filtros)
            .order_by(Coleta.DT_SINCRONIZACAO.desc(), Coleta.CO_SEQ_COLETA.desc())
            .offset(offset)
            .limit(limit)
        ).all()

        pendentes = (
            db.scalar(
                select(func.count())
                .select_from(ColetaAnexo)
                .where(
                    ColetaAnexo.CO_USUARIO == usuario_id,
                    ColetaAnexo.ST_REGISTRO_ATIVO == ATIVO,
                    ColetaAnexo.CO_ST_ENVIO.in_([StatusEnvioAnexo.PENDENTE, StatusEnvioAnexo.ERRO]),
                )
            )
            or 0
        )

        return StatusSincronizacaoResponse(
            DS_DISPOSITIVO=dispositivo,
            DT_ULTIMA_SINCRONIZACAO=contexto.sessao.DT_ULTIMA_SINCRONIZACAO,
            NU_TOTAL_CONFIRMADOS=total,
            NU_ANEXOS_PENDENTES=pendentes,
            CONFIRMADOS=[
                ColetaConfirmadaResponse(
                    DS_CLIENT_UUID=coleta.DS_CLIENT_UUID,
                    CO_SEQ_COLETA=coleta.CO_SEQ_COLETA,
                    NU_VERSAO=coleta.NU_VERSAO,
                    DT_SINCRONIZACAO=coleta.DT_SINCRONIZACAO,
                    NU_ANEXOS_PENDENTES=sum(
                        1
                        for anexo in coleta.anexos
                        if anexo.ST_REGISTRO_ATIVO == ATIVO
                        and anexo.CO_ST_ENVIO != StatusEnvioAnexo.CONCLUIDO
                    ),
                )
                for coleta in coletas
            ],
        )

    # ========================================================
    # COLETA DO APARELHO
    # ========================================================

    @staticmethod
    def _get_coleta_do_usuario(db: Session, usuario_id: int, coleta_id: int) -> Coleta:
        coleta = db.scalar(
            select(Coleta).where(
                Coleta.CO_SEQ_COLETA == coleta_id,
                Coleta.ST_REGISTRO_ATIVO == ATIVO,
            )
        )
        if coleta is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Registro de coleta não encontrado.",
            )
        if coleta.CO_USUARIO != usuario_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="O registro pertence a outro usuário.",
            )
        return coleta

    @staticmethod
    def remover_coleta_dispositivo(
        db: Session,
        contexto: ContextoDispositivo,
        coleta_id: int,
    ) -> None:
        """Exclusão lógica da coleta e dos seus anexos. Os arquivos são preservados."""
        usuario_id = contexto.usuario.co_seq_usuario
        try:
            coleta = ColetaService._get_coleta_do_usuario(db, usuario_id, coleta_id)
            agora = _agora()

            coleta.ST_REGISTRO_ATIVO = INATIVO
            coleta.CO_USUARIO_ATUALIZACAO = usuario_id
            coleta.DT_ATUALIZACAO = agora

            for anexo in coleta.anexos:
                anexo.ST_REGISTRO_ATIVO = INATIVO
                anexo.CO_USUARIO_ATUALIZACAO = usuario_id
                anexo.DT_ATUALIZACAO = agora

            db.commit()
        except Exception:
            db.rollback()
            raise

    # ========================================================
    # ENVIO DO ARQUIVO DO ANEXO
    # ========================================================

    @staticmethod
    def _resolver_anexo(
        db: Session,
        coleta: Coleta,
        usuario_id: int,
        client_uuid: str,
        tipo: TipoMidia,
        nome_arquivo: str,
    ) -> ColetaAnexo:
        anexo = db.scalar(
            select(ColetaAnexo)
            .where(ColetaAnexo.DS_CLIENT_UUID == client_uuid)
            .with_for_update(of=ColetaAnexo)
        )

        if anexo is None:
            anexo = ColetaAnexo(
                DS_CLIENT_UUID=client_uuid,
                CO_COLETA=coleta.CO_SEQ_COLETA,
                CO_USUARIO=usuario_id,
                CO_TP_MIDIA=tipo,
                NO_ARQUIVO=nome_arquivo,
                DT_COLETA=coleta.DT_COLETA,
                CO_ST_ENVIO=StatusEnvioAnexo.PENDENTE,
                NU_TENTATIVAS=0,
                CO_USUARIO_REGISTRO=usuario_id,
                CO_USUARIO_ATUALIZACAO=usuario_id,
                ST_REGISTRO_ATIVO=ATIVO,
            )
            db.add(anexo)
            db.flush()

        if anexo.CO_COLETA != coleta.CO_SEQ_COLETA:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="O anexo não pertence a este registro de coleta.",
            )
        return anexo

    @staticmethod
    def _medir_arquivo(arquivo: UploadFile) -> tuple[int, str]:
        """Calcula tamanho e hash sem carregar todo o arquivo na memória."""
        sha256 = hashlib.sha256()
        tamanho = 0
        arquivo.file.seek(0)

        while chunk := arquivo.file.read(ColetaService.CHUNK_SIZE):
            tamanho += len(chunk)
            if tamanho > settings.coleta_max_anexo_bytes:
                raise HTTPException(
                    status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                    detail="O arquivo excede o tamanho máximo permitido.",
                )
            sha256.update(chunk)

        if tamanho == 0:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="O arquivo enviado está vazio.",
            )
        return tamanho, sha256.hexdigest()

    @staticmethod
    def enviar_anexo(
        db: Session,
        contexto: ContextoDispositivo,
        coleta_id: int,
        arquivo: UploadFile,
        client_uuid: str,
        tipo: TipoMidia,
    ) -> EnvioAnexoResponse:
        """Falha no armazenamento não invalida a coleta: o anexo fica com Erro para reenvio."""
        usuario_id = contexto.usuario.co_seq_usuario

        nome_arquivo = (arquivo.filename or "").replace("\\", "/").split("/")[-1].strip()
        if not nome_arquivo or len(nome_arquivo) > 255:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Nome de arquivo inválido.",
            )

        coleta = ColetaService._get_coleta_do_usuario(db, usuario_id, coleta_id)
        anexo = ColetaService._resolver_anexo(
            db, coleta, usuario_id, client_uuid, tipo, nome_arquivo
        )

        # Idempotência: reenvio de anexo já armazenado não duplica o objeto.
        if anexo.CO_ST_ENVIO == StatusEnvioAnexo.CONCLUIDO:
            db.commit()
            return EnvioAnexoResponse(
                ST_SUCESSO=True,
                DS_MENSAGEM="Arquivo já armazenado.",
                ANEXO=ColetaAnexoResponse.model_validate(anexo),
            )

        tamanho, checksum = ColetaService._medir_arquivo(arquivo)
        content_type = (arquivo.content_type or "application/octet-stream")[:255]
        object_key = (
            f"coleta/{coleta.CO_SEQ_COLETA}/{uuid4().hex}{Path(nome_arquivo).suffix.lower()}"
        )

        anexo.NU_TENTATIVAS = (anexo.NU_TENTATIVAS or 0) + 1
        anexo.NO_ARQUIVO = nome_arquivo
        anexo.NU_TAMANHO_BYTES = tamanho
        anexo.DS_CONTENT_TYPE = content_type
        anexo.DS_CHECKSUM = checksum
        anexo.CO_USUARIO_ATUALIZACAO = usuario_id
        anexo.DT_ATUALIZACAO = _agora()

        storage = get_storage_service()
        try:
            storage.ensure_bucket()
            arquivo.file.seek(0)
            storage.upload_file(
                file=arquivo.file,
                object_key=object_key,
                content_type=content_type,
            )
        except (BotoCoreError, ClientError, S3UploadFailedError) as exc:
            logger.exception("Falha ao armazenar o anexo %s", client_uuid)
            anexo.CO_ST_ENVIO = StatusEnvioAnexo.ERRO
            anexo.DS_ERRO = f"Falha no armazenamento: {type(exc).__name__}"
            db.commit()
            return EnvioAnexoResponse(
                ST_SUCESSO=False,
                DS_MENSAGEM="Registro preservado; arquivo pendente de reenvio.",
                ANEXO=ColetaAnexoResponse.model_validate(anexo),
            )

        anexo.DS_OBJECT_KEY = object_key
        anexo.CO_ST_ENVIO = StatusEnvioAnexo.CONCLUIDO
        anexo.DT_UPLOAD = _agora()
        anexo.DS_ERRO = None
        db.commit()

        return EnvioAnexoResponse(
            ST_SUCESSO=True,
            DS_MENSAGEM="Arquivo armazenado com sucesso.",
            ANEXO=ColetaAnexoResponse.model_validate(anexo),
        )

    # ========================================================
    # PORTAL
    # ========================================================

    @staticmethod
    def _response(coleta: Coleta) -> dict:
        dados = {
            campo: getattr(coleta, campo)
            for campo in ColetaResponse.model_fields
            if hasattr(coleta, campo)
        }
        dados["NO_USUARIO"] = coleta.usuario.no_nome if coleta.usuario else None
        dados["NO_FORMULARIO"] = coleta.formulario_versao.formulario.NO_FORMULARIO
        dados["NU_TOTAL_ANEXOS"] = sum(
            1 for anexo in coleta.anexos if anexo.ST_REGISTRO_ATIVO == ATIVO
        )
        return dados

    @staticmethod
    def get_all(
        db: Session,
        usuario: Usuario,
        offset: int = 0,
        limit: int = 50,
        formulario: str | None = None,
        usuario_id: int | None = None,
        dt_inicio: datetime | None = None,
        dt_fim: datetime | None = None,
    ) -> list[ColetaResponse]:
        """Administradores veem todas as coletas; os demais, apenas as próprias."""
        filtros = [Coleta.ST_REGISTRO_ATIVO == ATIVO]

        if not _ve_todas(usuario):
            filtros.append(Coleta.CO_USUARIO == usuario.co_seq_usuario)
        elif usuario_id is not None:
            filtros.append(Coleta.CO_USUARIO == usuario_id)

        if formulario:
            filtros.append(Coleta.DS_CODIGO_FORMULARIO == formulario)
        if dt_inicio is not None:
            filtros.append(Coleta.DT_COLETA >= _utc(dt_inicio))
        if dt_fim is not None:
            filtros.append(Coleta.DT_COLETA <= _utc(dt_fim))

        coletas = db.scalars(
            select(Coleta)
            .where(*filtros)
            .order_by(Coleta.DT_COLETA.desc(), Coleta.CO_SEQ_COLETA.desc())
            .offset(offset)
            .limit(limit)
        ).all()

        return [ColetaResponse.model_validate(ColetaService._response(c)) for c in coletas]

    @staticmethod
    def get_coleta(db: Session, usuario: Usuario, coleta_id: int) -> Coleta:
        coleta = db.scalar(
            select(Coleta).where(
                Coleta.CO_SEQ_COLETA == coleta_id,
                Coleta.ST_REGISTRO_ATIVO == ATIVO,
            )
        )
        if coleta is None or (
            not _ve_todas(usuario) and coleta.CO_USUARIO != usuario.co_seq_usuario
        ):
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Registro de coleta não encontrado.",
            )
        return coleta

    @staticmethod
    def get_by_id(db: Session, usuario: Usuario, coleta_id: int) -> ColetaDetalheResponse:
        coleta = ColetaService.get_coleta(db, usuario, coleta_id)
        versao = coleta.formulario_versao

        return ColetaDetalheResponse.model_validate(
            {
                **ColetaService._response(coleta),
                "DS_RESPOSTAS": coleta.DS_RESPOSTAS,
                "DS_ESTRUTURA": versao.DS_ESTRUTURA,
                "ANEXOS": [
                    ColetaAnexoResponse.model_validate(anexo)
                    for anexo in coleta.anexos
                    if anexo.ST_REGISTRO_ATIVO == ATIVO
                ],
            }
        )

    @staticmethod
    def get_anexo(db: Session, usuario: Usuario, anexo_id: int) -> ColetaAnexo:
        anexo = db.scalar(
            select(ColetaAnexo).where(
                ColetaAnexo.CO_SEQ_COLETA_ANEXO == anexo_id,
                ColetaAnexo.ST_REGISTRO_ATIVO == ATIVO,
            )
        )
        if anexo is None or (not _ve_todas(usuario) and anexo.CO_USUARIO != usuario.co_seq_usuario):
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Anexo não encontrado.",
            )
        if anexo.CO_ST_ENVIO != StatusEnvioAnexo.CONCLUIDO or not anexo.DS_OBJECT_KEY:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="O arquivo deste anexo ainda não foi recebido.",
            )
        return anexo
