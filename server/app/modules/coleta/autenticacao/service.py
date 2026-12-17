from dataclasses import dataclass
from datetime import UTC, datetime
from hashlib import sha256

import jwt
from fastapi import HTTPException, status
from sqlalchemy import select, update
from sqlalchemy.orm import Session, joinedload

from app.core.enums import EventoAcessoAplicativo, StatusAtivoInativoBloqueado
from app.core.security import verificar_senha
from app.modules.autenticacao.schema import UsuarioAutenticadoResponse
from app.modules.autenticacao.service import DUMMY_PASSWORD_HASH
from app.modules.usuario.model import Usuario
from app.modules.usuario.service import create_usuario

from .model import ColetaAcesso, SessaoDispositivo
from .schema import (
    CadastroDispositivoRequest,
    DispositivoRequest,
    LocalizacaoRequest,
    LoginDispositivoRequest,
    SessaoDispositivoResponse,
    TokenDispositivoResponse,
)
from .token import TIPO_REFRESH, criar_access_token, criar_refresh_token, decodificar_token


@dataclass
class ContextoDispositivo:
    """Usuário e aparelho autenticados em uma requisição do aplicativo."""

    usuario: Usuario
    sessao: SessaoDispositivo


def _unauthorized(detail: str = "CPF ou senha inválidos") -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail=detail,
        headers={"WWW-Authenticate": "Bearer"},
    )


def _hash_token(token: str) -> str:
    return sha256(token.encode("utf-8")).hexdigest()


def _query_usuario():
    return select(Usuario).options(
        joinedload(Usuario.status),
        joinedload(Usuario.tipo_usuario),
    )


def usuario_response(usuario: Usuario) -> UsuarioAutenticadoResponse:
    return UsuarioAutenticadoResponse(
        co_seq_usuario=usuario.co_seq_usuario,
        no_nome=usuario.no_nome,
        ds_email=usuario.ds_email,
        co_tp_usuario=usuario.co_tp_usuario,
        no_tipo_usuario=usuario.tipo_usuario.no_dominio,
    )


def sessao_esta_ativa(sessao: SessaoDispositivo | None) -> bool:
    if sessao is None:
        return False
    expiracao = sessao.DT_EXPIRACAO
    if expiracao.tzinfo is None:
        expiracao = expiracao.replace(tzinfo=UTC)
    return (
        sessao.ST_REGISTRO_ATIVO == StatusAtivoInativoBloqueado.ATIVO
        and sessao.DT_REVOGACAO is None
        and expiracao > datetime.now(UTC)
    )


# ============================================================
# HISTÓRICO DE ACESSOS
# ============================================================


def registrar_acesso(
    db: Session,
    evento: EventoAcessoAplicativo,
    usuario_id: int,
    *,
    sessao: SessaoDispositivo | None = None,
    dispositivo: DispositivoRequest | None = None,
    ip: str | None = None,
    detalhe: str | None = None,
    localizacao: LocalizacaoRequest | None = None,
    **lote: int | str | None,
) -> None:
    """Acrescenta um evento ao histórico. Quem chama faz o commit."""
    origem = sessao if sessao is not None else dispositivo
    posicao = _posicao(localizacao)
    if sessao is not None and posicao:
        for campo, valor in posicao.items():
            setattr(sessao, campo, valor)
    db.add(
        ColetaAcesso(
            CO_USUARIO=usuario_id,
            CO_SESSAO_DISPOSITIVO=sessao.CO_SEQ_SESSAO_DISPOSITIVO if sessao else None,
            CO_TP_EVENTO=int(evento),
            DS_DISPOSITIVO=getattr(origem, "DS_DISPOSITIVO", None),
            NO_DISPOSITIVO=getattr(origem, "NO_DISPOSITIVO", None),
            DS_PLATAFORMA=getattr(origem, "DS_PLATAFORMA", None),
            DS_VERSAO_APLICATIVO=getattr(origem, "DS_VERSAO_APLICATIVO", None),
            DS_IP=ip[:45] if ip else None,
            DS_DETALHE=detalhe[:200] if detalhe else None,
            **posicao,
            **lote,
        )
    )


def _posicao(localizacao: LocalizacaoRequest | None) -> dict:
    if localizacao is None:
        return {}
    return {
        "NU_LATITUDE": round(localizacao.NU_LATITUDE, 6),
        "NU_LONGITUDE": round(localizacao.NU_LONGITUDE, 6),
        "NU_PRECISAO_M": (
            round(localizacao.NU_PRECISAO_M, 1) if localizacao.NU_PRECISAO_M is not None else None
        ),
        "DT_LOCALIZACAO": localizacao.DT_CAPTURA or datetime.now(UTC),
    }


def _recusar_login(
    db: Session,
    usuario: Usuario,
    dispositivo: DispositivoRequest,
    ip: str | None,
    motivo: str,
    detail: str,
) -> HTTPException:
    registrar_acesso(
        db,
        EventoAcessoAplicativo.LOGIN_RECUSADO,
        usuario.co_seq_usuario,
        dispositivo=dispositivo,
        ip=ip,
        detalhe=motivo,
        localizacao=dispositivo.LOCALIZACAO,
    )
    db.commit()
    return _unauthorized(detail)


# ============================================================
# SESSÃO
# ============================================================


def _abrir_sessao(
    db: Session,
    usuario: Usuario,
    dispositivo: DispositivoRequest,
) -> SessaoDispositivo:
    """Reaproveita a sessão do par usuário/aparelho; cada aparelho tem uma só."""
    sessao = db.scalar(
        select(SessaoDispositivo)
        .where(
            SessaoDispositivo.CO_USUARIO == usuario.co_seq_usuario,
            SessaoDispositivo.DS_DISPOSITIVO == dispositivo.DS_DISPOSITIVO,
        )
        .with_for_update(of=SessaoDispositivo)
    )

    if sessao is None:
        sessao = SessaoDispositivo(
            CO_USUARIO=usuario.co_seq_usuario,
            DS_DISPOSITIVO=dispositivo.DS_DISPOSITIVO,
            DS_TOKEN_HASH="0" * 64,
            DT_EXPIRACAO=datetime.now(UTC),
        )
        db.add(sessao)

    sessao.NO_DISPOSITIVO = dispositivo.NO_DISPOSITIVO
    sessao.DS_PLATAFORMA = dispositivo.DS_PLATAFORMA
    sessao.DS_VERSAO_APLICATIVO = dispositivo.DS_VERSAO_APLICATIVO
    db.flush()
    return sessao


def _emitir_tokens(
    db: Session,
    usuario: Usuario,
    sessao: SessaoDispositivo,
) -> TokenDispositivoResponse:
    agora = datetime.now(UTC)

    access_token, expires_in = criar_access_token(
        usuario,
        sessao.CO_SEQ_SESSAO_DISPOSITIVO,
        sessao.DS_DISPOSITIVO,
    )
    refresh_token, refresh_expiracao, refresh_expires_in = criar_refresh_token(
        usuario.co_seq_usuario,
        sessao.CO_SEQ_SESSAO_DISPOSITIVO,
        sessao.DS_DISPOSITIVO,
    )

    # Rotação: somente o refresh token mais recente é aceito.
    sessao.DS_TOKEN_HASH = _hash_token(refresh_token)
    sessao.DT_EXPIRACAO = refresh_expiracao
    sessao.DT_REVOGACAO = None
    sessao.ST_REGISTRO_ATIVO = StatusAtivoInativoBloqueado.ATIVO
    sessao.DT_ULTIMO_ACESSO = agora
    sessao.DT_ATUALIZACAO = agora
    db.flush()

    return TokenDispositivoResponse(
        access_token=access_token,
        refresh_token=refresh_token,
        expires_in=expires_in,
        refresh_expires_in=refresh_expires_in,
        usuario=usuario_response(usuario),
        sessao=SessaoDispositivoResponse.model_validate(sessao),
    )


# ============================================================
# LOGIN
# ============================================================


def login(
    db: Session,
    payload: LoginDispositivoRequest,
    ip: str | None = None,
) -> TokenDispositivoResponse:
    usuario = db.scalar(_query_usuario().where(Usuario.co_cpf == payload.co_cpf))
    hash_armazenado = usuario.ds_senha if usuario is not None else DUMMY_PASSWORD_HASH
    senha_valida = verificar_senha(payload.ds_senha, hash_armazenado)

    if usuario is None:
        raise _unauthorized()

    if not senha_valida:
        raise _recusar_login(
            db, usuario, payload.dispositivo, ip, "Senha inválida", "CPF ou senha inválidos"
        )

    if usuario.status.no_dominio != "Ativo":
        raise _recusar_login(
            db,
            usuario,
            payload.dispositivo,
            ip,
            f"Usuário {usuario.status.no_dominio.lower()}",
            "Usuário sem acesso à aplicação",
        )

    try:
        sessao = _abrir_sessao(db, usuario, payload.dispositivo)
        resultado = _emitir_tokens(db, usuario, sessao)
        registrar_acesso(
            db,
            EventoAcessoAplicativo.LOGIN,
            usuario.co_seq_usuario,
            sessao=sessao,
            ip=ip,
            localizacao=payload.dispositivo.LOCALIZACAO,
        )
        db.commit()
    except Exception:
        db.rollback()
        raise

    return resultado


# ============================================================
# CADASTRO
# ============================================================


def cadastrar(
    db: Session,
    payload: CadastroDispositivoRequest,
    ip: str | None = None,
) -> TokenDispositivoResponse:
    """Cria a conta pelo mesmo fluxo do cadastro público do portal e já vincula o aparelho."""
    criado = create_usuario(db, payload)
    usuario = db.scalar(_query_usuario().where(Usuario.co_seq_usuario == criado.co_seq_usuario))

    try:
        sessao = _abrir_sessao(db, usuario, payload.dispositivo)
        resultado = _emitir_tokens(db, usuario, sessao)
        registrar_acesso(
            db,
            EventoAcessoAplicativo.CADASTRO,
            usuario.co_seq_usuario,
            sessao=sessao,
            ip=ip,
            localizacao=payload.dispositivo.LOCALIZACAO,
        )
        db.commit()
    except Exception:
        db.rollback()
        raise

    return resultado


# ============================================================
# RENOVAÇÃO
# ============================================================


def renovar(
    db: Session,
    refresh_token: str,
    ip: str | None = None,
) -> TokenDispositivoResponse:
    try:
        claims = decodificar_token(refresh_token, TIPO_REFRESH)
        sessao_id = int(claims["sid"])
        usuario_id = int(claims["sub"])
    except jwt.ExpiredSignatureError as error:
        raise _unauthorized("Refresh token expirado") from error
    except (jwt.InvalidTokenError, KeyError, TypeError, ValueError) as error:
        raise _unauthorized("Refresh token inválido") from error

    sessao = db.scalar(
        select(SessaoDispositivo)
        .where(SessaoDispositivo.CO_SEQ_SESSAO_DISPOSITIVO == sessao_id)
        .with_for_update(of=SessaoDispositivo)
    )

    if not sessao_esta_ativa(sessao) or sessao.CO_USUARIO != usuario_id:
        raise _unauthorized("Sessão do dispositivo revogada ou expirada")

    if sessao.DS_TOKEN_HASH != _hash_token(refresh_token):
        # Reuso de refresh token já rotacionado: revoga a sessão do aparelho.
        sessao.DT_REVOGACAO = datetime.now(UTC)
        registrar_acesso(
            db,
            EventoAcessoAplicativo.SESSAO_REVOGADA,
            sessao.CO_USUARIO,
            sessao=sessao,
            ip=ip,
            detalhe="Refresh token reutilizado",
        )
        db.commit()
        raise _unauthorized("Refresh token reutilizado; sessão revogada")

    usuario = db.scalar(_query_usuario().where(Usuario.co_seq_usuario == usuario_id))
    if usuario is None or usuario.status.no_dominio != "Ativo":
        sessao.DT_REVOGACAO = datetime.now(UTC)
        registrar_acesso(
            db,
            EventoAcessoAplicativo.SESSAO_REVOGADA,
            sessao.CO_USUARIO,
            sessao=sessao,
            ip=ip,
            detalhe="Usuário sem acesso à aplicação",
        )
        db.commit()
        raise _unauthorized("Usuário sem acesso à aplicação")

    resultado = _emitir_tokens(db, usuario, sessao)
    db.commit()
    return resultado


# ============================================================
# LOGOUT
# ============================================================


def logout(
    db: Session,
    contexto: ContextoDispositivo,
    todos_dispositivos: bool,
    ip: str | None = None,
) -> int:
    agora = datetime.now(UTC)

    if not todos_dispositivos:
        contexto.sessao.DT_REVOGACAO = agora
        registrar_acesso(
            db,
            EventoAcessoAplicativo.LOGOUT,
            contexto.usuario.co_seq_usuario,
            sessao=contexto.sessao,
            ip=ip,
        )
        db.commit()
        return 1

    resultado = db.execute(
        update(SessaoDispositivo)
        .where(
            SessaoDispositivo.CO_USUARIO == contexto.usuario.co_seq_usuario,
            SessaoDispositivo.DT_REVOGACAO.is_(None),
        )
        .values(DT_REVOGACAO=agora)
    )
    total = resultado.rowcount or 0
    registrar_acesso(
        db,
        EventoAcessoAplicativo.LOGOUT,
        contexto.usuario.co_seq_usuario,
        sessao=contexto.sessao,
        ip=ip,
        detalhe=f"Saiu de todos os aparelhos ({total} sessões encerradas)",
    )
    db.commit()
    return total


def registrar_sincronizacao(sessao: SessaoDispositivo) -> None:
    agora = datetime.now(UTC)
    sessao.DT_ULTIMA_SINCRONIZACAO = agora
    sessao.DT_ATUALIZACAO = agora


def registrar_formulario_baixado(
    db: Session,
    sessao: SessaoDispositivo,
    codigo: str,
    versao: int,
) -> None:
    """Anota no aparelho a versão do formulário que ele acabou de baixar."""
    formularios = dict(sessao.DS_FORMULARIOS or {})
    formularios[codigo] = {"versao": versao, "dt": datetime.now(UTC).isoformat()}
    sessao.DS_FORMULARIOS = formularios
    db.commit()
