from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.modules.autenticacao.dependency import requer_tipos_usuario

from .schema import (
    AcessoResponse,
    DispositivoMonitoradoResponse,
    SituacaoDispositivo,
)
from .service import ColetaMonitoramentoService

router = APIRouter(
    prefix="/coleta/monitoramento",
    tags=["Coleta em Campo - Monitoramento"],
)

DatabaseSession = Annotated[Session, Depends(get_db)]

ApenasAdministradorOuMaster = Depends(
    requer_tipos_usuario(
        "Administrador",
        "Master",
    )
)


@router.get(
    "/dispositivos",
    response_model=list[DispositivoMonitoradoResponse],
    dependencies=[ApenasAdministradorOuMaster],
)
def dispositivos(
    db: DatabaseSession,
    offset: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=100),
    situacao: SituacaoDispositivo | None = None,
    usuario_id: int | None = Query(default=None, ge=1),
    busca: str | None = Query(default=None, max_length=100),
):
    return ColetaMonitoramentoService.dispositivos(
        db=db,
        offset=offset,
        limit=limit,
        situacao=situacao,
        usuario_id=usuario_id,
        busca=busca,
    )


@router.get(
    "/acessos",
    response_model=list[AcessoResponse],
    dependencies=[ApenasAdministradorOuMaster],
)
def acessos(
    db: DatabaseSession,
    offset: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=100),
    usuario_id: int | None = Query(default=None, ge=1),
    sessao_id: int | None = Query(default=None, ge=1),
    evento: int | None = Query(default=None, ge=53, le=58),
    dt_inicio: Annotated[datetime | None, Query()] = None,
    dt_fim: Annotated[datetime | None, Query()] = None,
):
    return ColetaMonitoramentoService.acessos(
        db=db,
        offset=offset,
        limit=limit,
        usuario_id=usuario_id,
        sessao_id=sessao_id,
        evento=evento,
        dt_inicio=dt_inicio,
        dt_fim=dt_fim,
    )
