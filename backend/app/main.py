"""Punto de entrada de la API (Vercel detecta `app` en este archivo)."""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text

from app.api import dashboard as dashboard_api
from app.api import offers as offers_api
from app.api import casework, chat, control, presential, reports
from app.api import batches, citizen, deliveries, my_entity, registration, requests
from app.core.config import settings
from app.db.session import engine
from app.schemas.health import HealthOut

app = FastAPI(title="empatIA API", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(batches.router)
app.include_router(citizen.router)
app.include_router(registration.router)
app.include_router(requests.router)
app.include_router(my_entity.router)
app.include_router(deliveries.router)
app.include_router(deliveries.alerts_router)
app.include_router(dashboard_api.router)
app.include_router(offers_api.router)
app.include_router(casework.router)
app.include_router(reports.router)
app.include_router(control.router)
app.include_router(chat.router)
app.include_router(presential.router)


@app.get(
    "/health",
    response_model=HealthOut,
    responses={503: {"model": HealthOut, "description": "Base de datos no disponible"}},
)
def health():
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
    except Exception:
        return JSONResponse(status_code=503, content={"status": "error", "db": False})
    return HealthOut(status="ok", db=True)
