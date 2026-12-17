from fastapi import APIRouter

from app.modules.health.router import router as health_router
from app.modules.usuario.router import router as usuario_router
from app.modules.autenticacao.router import router as autenticacao_router
from app.modules.catalogo.router import router as catalogo_router
from app.modules.coleta.router import router as coleta_router
from app.modules.coleta.autenticacao.router import router as coleta_autenticacao_router
from app.modules.coleta.formulario.router import router as coleta_formulario_router
from app.modules.coleta.monitoramento.router import router as coleta_monitoramento_router

api_router = APIRouter()
api_router.include_router(health_router)
api_router.include_router(usuario_router)
api_router.include_router(autenticacao_router)
api_router.include_router(catalogo_router)
api_router.include_router(coleta_autenticacao_router)
api_router.include_router(coleta_formulario_router)
api_router.include_router(coleta_router)
api_router.include_router(coleta_monitoramento_router)
