from typing import Annotated
from urllib.parse import quote

from fastapi import APIRouter, Depends, Response
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.modules.autenticacao.dependency import requer_tipos_usuario
from app.modules.coleta.autenticacao.dependency import DispositivoAtual
from app.modules.coleta.autenticacao.service import (
    ContextoDispositivo,
    registrar_formulario_baixado,
)

from .pdf import gerar_pdf_formulario
from .schema import (
    CatalogoFormularioResponse,
    ColetaFormularioResponse,
    ColetaFormularioVersaoResponse,
    EstruturaFormularioResponse,
)
from .service import ColetaFormularioService

router = APIRouter(
    prefix="/coleta/formularios",
    tags=["Coleta em Campo - Formulários"],
)

DatabaseSession = Annotated[Session, Depends(get_db)]

ApenasAdministradorOuMaster = Depends(
    requer_tipos_usuario(
        "Administrador",
        "Master",
    )
)


# ============================================================
# CATÁLOGO (APLICATIVO)
# ============================================================
# Declaradas antes de "/{formulario_id}" para que "catalogo"
# não seja interpretado como identificador.


def _anotar_download(
    db: Session,
    contexto: ContextoDispositivo,
    estrutura: EstruturaFormularioResponse,
) -> None:
    registrar_formulario_baixado(db, contexto.sessao, estrutura.DS_CODIGO, estrutura.NU_VERSAO)


@router.get("/catalogo", response_model=CatalogoFormularioResponse)
def catalogo(db: DatabaseSession, contexto: DispositivoAtual):
    return ColetaFormularioService.catalogo(db=db, usuario=contexto.usuario)


@router.get("/catalogo/{codigo}", response_model=EstruturaFormularioResponse)
def estrutura_vigente(codigo: str, db: DatabaseSession, contexto: DispositivoAtual):
    estrutura = ColetaFormularioService.estrutura_para_app(
        db=db,
        codigo=codigo,
        usuario=contexto.usuario,
    )
    _anotar_download(db, contexto, estrutura)
    return estrutura


@router.get(
    "/catalogo/{codigo}/versoes/{numero}",
    response_model=EstruturaFormularioResponse,
)
def estrutura_por_versao(
    codigo: str,
    numero: int,
    db: DatabaseSession,
    contexto: DispositivoAtual,
):
    estrutura = ColetaFormularioService.estrutura_para_app(
        db=db,
        codigo=codigo,
        usuario=contexto.usuario,
        numero=numero,
    )
    _anotar_download(db, contexto, estrutura)
    return estrutura


# ============================================================
# PORTAL (SOMENTE LEITURA)
# ============================================================


@router.get(
    "",
    response_model=list[ColetaFormularioResponse],
    dependencies=[ApenasAdministradorOuMaster],
)
def get_all(db: DatabaseSession):
    return ColetaFormularioService.get_all(db=db)


@router.get(
    "/{formulario_id}",
    response_model=ColetaFormularioResponse,
    dependencies=[ApenasAdministradorOuMaster],
)
def get_by_id(formulario_id: int, db: DatabaseSession):
    return ColetaFormularioService.get_by_id(db=db, formulario_id=formulario_id)


@router.get(
    "/{formulario_id}/versoes",
    response_model=list[ColetaFormularioVersaoResponse],
    dependencies=[ApenasAdministradorOuMaster],
)
def get_versoes(formulario_id: int, db: DatabaseSession):
    return ColetaFormularioService.get_versoes(db=db, formulario_id=formulario_id)


@router.get(
    "/{formulario_id}/versoes/{numero}",
    response_model=ColetaFormularioVersaoResponse,
    dependencies=[ApenasAdministradorOuMaster],
)
def get_versao(formulario_id: int, numero: int, db: DatabaseSession):
    return ColetaFormularioService.get_versao(
        db=db,
        formulario_id=formulario_id,
        numero=numero,
    )


@router.get(
    "/{formulario_id}/versoes/{numero}/pdf",
    dependencies=[ApenasAdministradorOuMaster],
)
def baixar_pdf_versao(formulario_id: int, numero: int, db: DatabaseSession):
    versao = ColetaFormularioService.get_versao(
        db=db,
        formulario_id=formulario_id,
        numero=numero,
    )
    conteudo = gerar_pdf_formulario(versao)
    nome = f"formulario_{versao.formulario.DS_CODIGO}_v{versao.NU_VERSAO}.pdf"
    return Response(
        content=conteudo,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f"attachment; filename*=UTF-8''{quote(nome)}",
            "X-Content-Type-Options": "nosniff",
        },
    )
