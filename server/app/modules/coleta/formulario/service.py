from dataclasses import dataclass
from datetime import UTC, datetime

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.enums import StatusAtivoInativoBloqueado, StatusVersaoFormulario
from app.modules.coleta.model import Coleta
from app.modules.usuario.model import Usuario

from .estrutura import hash_catalogo, total_perguntas
from .model import ColetaFormulario, ColetaFormularioVersao
from .schema import (
    CatalogoFormularioItemResponse,
    CatalogoFormularioResponse,
    ColetaFormularioResponse,
    EstruturaFormularioResponse,
)

TIPOS_ACESSO_TOTAL = {"Administrador", "Master"}

# Versões que o aplicativo pode ter usado em campo e cujo envio continua aceito.
STATUS_ACEITOS_NA_COLETA = (
    StatusVersaoFormulario.PUBLICADA,
    StatusVersaoFormulario.SUBSTITUIDA,
)


@dataclass
class VersaoDaColeta:
    """Versão declarada por um registro enviado pelo aplicativo."""

    formulario: ColetaFormulario
    versao: ColetaFormularioVersao
    vigente: bool
    versao_vigente: int | None


class ColetaFormularioService:
    # ========================================================
    # ACESSO
    # ========================================================

    @staticmethod
    def pode_usar(formulario: ColetaFormulario, usuario: Usuario) -> bool:
        return usuario.tipo_usuario.no_dominio in TIPOS_ACESSO_TOTAL or usuario.co_tp_usuario in (
            formulario.DS_TIPOS_USUARIO or []
        )

    @staticmethod
    def _garantir_acesso(formulario: ColetaFormulario, usuario: Usuario) -> None:
        if not ColetaFormularioService.pode_usar(formulario, usuario):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Seu tipo de usuário não está autorizado a usar este formulário.",
            )

    # ========================================================
    # CONSULTAS BÁSICAS
    # ========================================================

    @staticmethod
    def _get_por_codigo(db: Session, codigo: str) -> ColetaFormulario:
        formulario = db.scalar(
            select(ColetaFormulario).where(
                ColetaFormulario.DS_CODIGO == codigo,
                ColetaFormulario.ST_REGISTRO_ATIVO == StatusAtivoInativoBloqueado.ATIVO,
            )
        )
        if formulario is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Formulário '{codigo}' não encontrado.",
            )
        return formulario

    @staticmethod
    def _get_versao(
        formulario: ColetaFormulario,
        numero: int | None = None,
    ) -> ColetaFormularioVersao | None:
        """Sem número: a vigente. Com número: publicada ou substituída."""
        numero = numero if numero is not None else formulario.NU_VERSAO_PUBLICADA
        return next(
            (
                versao
                for versao in formulario.versoes
                if versao.NU_VERSAO == numero
                and versao.ST_REGISTRO_ATIVO == StatusAtivoInativoBloqueado.ATIVO
                and versao.CO_ST_VERSAO in STATUS_ACEITOS_NA_COLETA
            ),
            None,
        )

    # ========================================================
    # CATÁLOGO (APLICATIVO)
    # ========================================================

    @staticmethod
    def catalogo(db: Session, usuario: Usuario) -> CatalogoFormularioResponse:
        """Manifesto que o aplicativo compara com a cópia offline antes de liberar a coleta."""
        formularios = db.scalars(
            select(ColetaFormulario)
            .where(ColetaFormulario.ST_REGISTRO_ATIVO == StatusAtivoInativoBloqueado.ATIVO)
            .order_by(ColetaFormulario.NO_FORMULARIO)
        ).all()

        itens: list[CatalogoFormularioItemResponse] = []
        for formulario in formularios:
            if not ColetaFormularioService.pode_usar(formulario, usuario):
                continue
            versao = ColetaFormularioService._get_versao(formulario)
            if versao is None:
                continue
            itens.append(
                CatalogoFormularioItemResponse(
                    DS_CODIGO=formulario.DS_CODIGO,
                    NO_FORMULARIO=formulario.NO_FORMULARIO,
                    DS_DESCRICAO=formulario.DS_DESCRICAO,
                    DS_CATEGORIA=formulario.DS_CATEGORIA,
                    NU_VERSAO=versao.NU_VERSAO,
                    DS_HASH=versao.DS_HASH,
                    DT_PUBLICACAO=versao.DT_PUBLICACAO,
                    NU_TOTAL_PERGUNTAS=total_perguntas(versao.DS_ESTRUTURA),
                )
            )

        return CatalogoFormularioResponse(
            DT_GERACAO=datetime.now(UTC),
            DS_HASH_CATALOGO=hash_catalogo([(i.DS_CODIGO, i.NU_VERSAO, i.DS_HASH) for i in itens]),
            NU_TOTAL=len(itens),
            FORMULARIOS=itens,
        )

    @staticmethod
    def estrutura_para_app(
        db: Session,
        codigo: str,
        usuario: Usuario,
        numero: int | None = None,
    ) -> EstruturaFormularioResponse:
        formulario = ColetaFormularioService._get_por_codigo(db, codigo)
        ColetaFormularioService._garantir_acesso(formulario, usuario)

        versao = ColetaFormularioService._get_versao(formulario, numero)
        if versao is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Nenhuma versão publicada deste formulário.",
            )

        return EstruturaFormularioResponse(
            DS_CODIGO=formulario.DS_CODIGO,
            NU_VERSAO=versao.NU_VERSAO,
            DS_HASH=versao.DS_HASH,
            CO_ST_VERSAO=versao.CO_ST_VERSAO,
            ST_VIGENTE=versao.NU_VERSAO == formulario.NU_VERSAO_PUBLICADA,
            DT_PUBLICACAO=versao.DT_PUBLICACAO,
            DS_ESTRUTURA=versao.DS_ESTRUTURA,
        )

    @staticmethod
    def resolver_para_coleta(
        db: Session,
        codigo: str,
        numero: int,
        usuario: Usuario,
    ) -> VersaoDaColeta:
        """Localiza a versão declarada pelo aplicativo e diz se ela ainda é a vigente.

        Versão antiga não é recusada: o registro foi preenchido em campo com a estrutura
        que o aparelho tinha. O que volta é o aviso para o aplicativo se atualizar.
        """
        formulario = ColetaFormularioService._get_por_codigo(db, codigo)
        ColetaFormularioService._garantir_acesso(formulario, usuario)

        versao = ColetaFormularioService._get_versao(formulario, numero)
        if versao is None:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=(
                    f"A versão {numero} do formulário '{codigo}' não existe ou nunca foi publicada."
                ),
            )

        return VersaoDaColeta(
            formulario=formulario,
            versao=versao,
            vigente=versao.NU_VERSAO == formulario.NU_VERSAO_PUBLICADA,
            versao_vigente=formulario.NU_VERSAO_PUBLICADA,
        )

    # ========================================================
    # PORTAL
    # ========================================================

    @staticmethod
    def _response(
        formulario: ColetaFormulario,
        total_coletas: int,
    ) -> ColetaFormularioResponse:
        versao = ColetaFormularioService._get_versao(formulario)
        return ColetaFormularioResponse.model_validate(
            {
                **{
                    campo: getattr(formulario, campo)
                    for campo in ColetaFormularioResponse.model_fields
                    if hasattr(formulario, campo)
                },
                "NU_TOTAL_PERGUNTAS": total_perguntas(versao.DS_ESTRUTURA if versao else None),
                "NU_TOTAL_COLETAS": total_coletas,
            }
        )

    @staticmethod
    def _contar_coletas(db: Session) -> dict[str, int]:
        linhas = db.execute(
            select(Coleta.DS_CODIGO_FORMULARIO, func.count())
            .where(Coleta.ST_REGISTRO_ATIVO == StatusAtivoInativoBloqueado.ATIVO)
            .group_by(Coleta.DS_CODIGO_FORMULARIO)
        ).all()
        return {codigo: total for codigo, total in linhas}

    @staticmethod
    def get_all(db: Session) -> list[ColetaFormularioResponse]:
        formularios = db.scalars(
            select(ColetaFormulario)
            .where(ColetaFormulario.ST_REGISTRO_ATIVO == StatusAtivoInativoBloqueado.ATIVO)
            .order_by(ColetaFormulario.NO_FORMULARIO)
        ).all()
        totais = ColetaFormularioService._contar_coletas(db)

        return [
            ColetaFormularioService._response(formulario, totais.get(formulario.DS_CODIGO, 0))
            for formulario in formularios
        ]

    @staticmethod
    def _get_or_404(db: Session, formulario_id: int) -> ColetaFormulario:
        formulario = db.scalar(
            select(ColetaFormulario).where(
                ColetaFormulario.CO_SEQ_FORMULARIO == formulario_id,
                ColetaFormulario.ST_REGISTRO_ATIVO == StatusAtivoInativoBloqueado.ATIVO,
            )
        )
        if formulario is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Formulário não encontrado.",
            )
        return formulario

    @staticmethod
    def get_by_id(db: Session, formulario_id: int) -> ColetaFormularioResponse:
        formulario = ColetaFormularioService._get_or_404(db, formulario_id)
        totais = ColetaFormularioService._contar_coletas(db)
        return ColetaFormularioService._response(formulario, totais.get(formulario.DS_CODIGO, 0))

    @staticmethod
    def get_versoes(db: Session, formulario_id: int) -> list[ColetaFormularioVersao]:
        formulario = ColetaFormularioService._get_or_404(db, formulario_id)
        return [
            versao
            for versao in formulario.versoes
            if versao.ST_REGISTRO_ATIVO == StatusAtivoInativoBloqueado.ATIVO
        ]

    @staticmethod
    def get_versao(db: Session, formulario_id: int, numero: int) -> ColetaFormularioVersao:
        formulario = ColetaFormularioService._get_or_404(db, formulario_id)
        versao = ColetaFormularioService._get_versao(formulario, numero)
        if versao is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Versão do formulário não encontrada.",
            )
        return versao
