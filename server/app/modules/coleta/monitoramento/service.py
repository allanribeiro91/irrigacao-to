"""Consultas do portal sobre o uso do aplicativo de coleta. Somente leitura."""

import unicodedata
from datetime import UTC, datetime

from sqlalchemy import and_, func, or_, select
from sqlalchemy.orm import Session

from app.core.enums import (
    StatusAtivoInativoBloqueado,
    StatusVersaoFormulario,
)
from app.modules.coleta.autenticacao.model import ColetaAcesso, SessaoDispositivo
from app.modules.coleta.formulario.model import ColetaFormulario, ColetaFormularioVersao
from app.modules.coleta.model import Coleta
from app.modules.usuario.model import Usuario

from .schema import (
    AcessoResponse,
    DispositivoMonitoradoResponse,
    FormularioNoAparelhoResponse,
    SituacaoDispositivo,
)

ATIVO = StatusAtivoInativoBloqueado.ATIVO

# Busca sem acento no banco, sem depender da extensão unaccent.
_COM_ACENTO = "áàâãäéèêëíìîïóòôõöúùûüçñ"
_SEM_ACENTO = "aaaaaeeeeiiiiooooouuuucn"


def _sem_acento(texto: str) -> str:
    decomposto = unicodedata.normalize("NFD", texto)
    return "".join(c for c in decomposto if unicodedata.category(c) != "Mn").lower().strip()


def _coluna_sem_acento(coluna):
    return func.translate(func.lower(func.coalesce(coluna, "")), _COM_ACENTO, _SEM_ACENTO)


def _agora() -> datetime:
    return datetime.now(UTC)


def _utc(valor: datetime | None) -> datetime | None:
    if valor is None or valor.tzinfo is not None:
        return valor
    return valor.replace(tzinfo=UTC)


def _conectada(agora: datetime):
    return and_(
        SessaoDispositivo.ST_REGISTRO_ATIVO == ATIVO,
        SessaoDispositivo.DT_REVOGACAO.is_(None),
        SessaoDispositivo.DT_EXPIRACAO > agora,
    )


def _situacao(sessao: SessaoDispositivo, agora: datetime) -> SituacaoDispositivo:
    if sessao.DT_REVOGACAO is not None or sessao.ST_REGISTRO_ATIVO != ATIVO:
        return "ENCERRADO"
    if _utc(sessao.DT_EXPIRACAO) <= agora:
        return "EXPIRADO"
    return "CONECTADO"


class ColetaMonitoramentoService:
    @staticmethod
    def _versoes_vigentes(db: Session) -> dict[str, tuple[int, str]]:
        """Código do formulário → (versão publicada, nome)."""
        linhas = db.execute(
            select(
                ColetaFormulario.DS_CODIGO,
                func.max(ColetaFormularioVersao.NU_VERSAO),
                ColetaFormulario.NO_FORMULARIO,
            )
            .join(
                ColetaFormularioVersao,
                ColetaFormularioVersao.CO_FORMULARIO == ColetaFormulario.CO_SEQ_FORMULARIO,
            )
            .where(ColetaFormularioVersao.CO_ST_VERSAO == int(StatusVersaoFormulario.PUBLICADA))
            .group_by(ColetaFormulario.DS_CODIGO, ColetaFormulario.NO_FORMULARIO)
        ).all()
        return {codigo: (versao, nome) for codigo, versao, nome in linhas}

    @staticmethod
    def _formularios_do_aparelho(
        baixados: dict | None,
        vigentes: dict[str, tuple[int, str]],
    ) -> list[FormularioNoAparelhoResponse]:
        itens = []
        for codigo, info in sorted((baixados or {}).items()):
            versao = int(info.get("versao", 0))
            vigente, nome = vigentes.get(codigo, (None, None))
            itens.append(
                FormularioNoAparelhoResponse(
                    DS_CODIGO=codigo,
                    NO_FORMULARIO=nome,
                    NU_VERSAO=versao,
                    NU_VERSAO_VIGENTE=vigente,
                    ST_ATUALIZADO=vigente is None or versao >= vigente,
                    DT_DOWNLOAD=info.get("dt"),
                )
            )
        return itens

    @staticmethod
    def dispositivos(
        db: Session,
        offset: int = 0,
        limit: int = 50,
        situacao: SituacaoDispositivo | None = None,
        usuario_id: int | None = None,
        busca: str | None = None,
    ) -> list[DispositivoMonitoradoResponse]:
        agora = _agora()
        filtros = []

        if usuario_id is not None:
            filtros.append(SessaoDispositivo.CO_USUARIO == usuario_id)
        if situacao == "CONECTADO":
            filtros.append(_conectada(agora))
        elif situacao == "ENCERRADO":
            filtros.append(
                or_(
                    SessaoDispositivo.DT_REVOGACAO.is_not(None),
                    SessaoDispositivo.ST_REGISTRO_ATIVO != ATIVO,
                )
            )
        elif situacao == "EXPIRADO":
            filtros.extend(
                [
                    SessaoDispositivo.DT_REVOGACAO.is_(None),
                    SessaoDispositivo.ST_REGISTRO_ATIVO == ATIVO,
                    SessaoDispositivo.DT_EXPIRACAO <= agora,
                ]
            )
        termo = _sem_acento(busca or "")
        if termo:
            padrao = f"%{termo}%"
            filtros.append(
                or_(
                    *(
                        _coluna_sem_acento(coluna).like(padrao)
                        for coluna in (
                            Usuario.no_nome,
                            Usuario.ds_email,
                            SessaoDispositivo.NO_DISPOSITIVO,
                            SessaoDispositivo.DS_VERSAO_APLICATIVO,
                            SessaoDispositivo.DS_PLATAFORMA,
                        )
                    )
                )
            )

        coletas = (
            select(func.count(Coleta.CO_SEQ_COLETA))
            .where(
                Coleta.CO_SESSAO_DISPOSITIVO == SessaoDispositivo.CO_SEQ_SESSAO_DISPOSITIVO,
                Coleta.ST_REGISTRO_ATIVO == ATIVO,
            )
            .correlate(SessaoDispositivo)
            .scalar_subquery()
        )

        linhas = db.execute(
            select(SessaoDispositivo, coletas)
            .join(Usuario, Usuario.co_seq_usuario == SessaoDispositivo.CO_USUARIO)
            .where(*filtros)
            .order_by(
                _conectada(agora).desc(),
                SessaoDispositivo.DT_ULTIMO_ACESSO.desc().nulls_last(),
                SessaoDispositivo.CO_SEQ_SESSAO_DISPOSITIVO.desc(),
            )
            .offset(offset)
            .limit(limit)
        ).all()

        vigentes = ColetaMonitoramentoService._versoes_vigentes(db)

        return [
            DispositivoMonitoradoResponse(
                CO_SEQ_SESSAO_DISPOSITIVO=sessao.CO_SEQ_SESSAO_DISPOSITIVO,
                CO_USUARIO=sessao.CO_USUARIO,
                NO_USUARIO=sessao.usuario.no_nome,
                DS_EMAIL=sessao.usuario.ds_email,
                NO_TIPO_USUARIO=sessao.usuario.tipo_usuario.no_dominio,
                DS_DISPOSITIVO=sessao.DS_DISPOSITIVO,
                NO_DISPOSITIVO=sessao.NO_DISPOSITIVO,
                DS_PLATAFORMA=sessao.DS_PLATAFORMA,
                DS_VERSAO_APLICATIVO=sessao.DS_VERSAO_APLICATIVO,
                SITUACAO=_situacao(sessao, agora),
                DT_REGISTRO=sessao.DT_REGISTRO,
                DT_ULTIMO_ACESSO=sessao.DT_ULTIMO_ACESSO,
                DT_ULTIMA_SINCRONIZACAO=sessao.DT_ULTIMA_SINCRONIZACAO,
                DT_EXPIRACAO=sessao.DT_EXPIRACAO,
                DT_REVOGACAO=sessao.DT_REVOGACAO,
                NU_COLETAS=total or 0,
                NU_LATITUDE=sessao.NU_LATITUDE,
                NU_LONGITUDE=sessao.NU_LONGITUDE,
                NU_PRECISAO_M=sessao.NU_PRECISAO_M,
                DT_LOCALIZACAO=sessao.DT_LOCALIZACAO,
                FORMULARIOS=ColetaMonitoramentoService._formularios_do_aparelho(
                    sessao.DS_FORMULARIOS, vigentes
                ),
            )
            for sessao, total in linhas
        ]

    @staticmethod
    def acessos(
        db: Session,
        offset: int = 0,
        limit: int = 50,
        usuario_id: int | None = None,
        sessao_id: int | None = None,
        evento: int | None = None,
        dt_inicio: datetime | None = None,
        dt_fim: datetime | None = None,
    ) -> list[AcessoResponse]:
        filtros = []
        if usuario_id is not None:
            filtros.append(ColetaAcesso.CO_USUARIO == usuario_id)
        if sessao_id is not None:
            filtros.append(ColetaAcesso.CO_SESSAO_DISPOSITIVO == sessao_id)
        if evento is not None:
            filtros.append(ColetaAcesso.CO_TP_EVENTO == evento)
        if dt_inicio is not None:
            filtros.append(ColetaAcesso.DT_REGISTRO >= _utc(dt_inicio))
        if dt_fim is not None:
            filtros.append(ColetaAcesso.DT_REGISTRO <= _utc(dt_fim))

        registros = db.scalars(
            select(ColetaAcesso)
            .where(*filtros)
            .order_by(ColetaAcesso.DT_REGISTRO.desc(), ColetaAcesso.CO_SEQ_COLETA_ACESSO.desc())
            .offset(offset)
            .limit(limit)
        ).all()

        campos = AcessoResponse.model_fields
        return [
            AcessoResponse.model_validate(
                {
                    **{c: getattr(r, c) for c in campos if hasattr(r, c)},
                    "NO_USUARIO": r.usuario.no_nome,
                    "NO_EVENTO": r.tipo_evento.no_dominio,
                }
            )
            for r in registros
        ]
