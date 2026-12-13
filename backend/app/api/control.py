"""Ente de control (Flujo 6, Vistas 3.1 a 3.4) y «Ver identidad». Solo rol `control`."""

from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from sqlalchemy.orm import Session

from app.api.deps import get_db, require_roles
from app.api.errors import SpanishValidationRoute
from app.models import AppUser
from app.schemas.control import (
    ControlDispute, ControlDuplicate, ControlReport, ControlReportPatch, ControlReportsOut, ControlSummary,
    RevealIn, RevealOut, RiskEntity,
)
from app.services import control as svc
from app.services.deliveries import DeliveryError

router = APIRouter(prefix="/api/v1/control", tags=["ente de control"], route_class=SpanishValidationRoute)

control = require_roles("control")

_ERRORS = {401: {"description": "Sin sesión"}, 403: {"description": "Solo para el ente de control"}}


def _http(exc: DeliveryError) -> HTTPException:
    return HTTPException(status_code=exc.status_code, detail=exc.message)


@router.get("/resumen", response_model=ControlSummary, summary="Inicio del ente de control", responses=_ERRORS)
def summary(_: AppUser = Depends(control), db: Session = Depends(get_db)):
    return svc.summary(db)


@router.get("/reportes", response_model=ControlReportsOut,
            summary="Reportes ciudadanos agrupados por municipio, barrio y programa", responses=_ERRORS)
def reports(
    estado: Literal["received", "in_review", "referred", "closed"] | None = Query(None),
    limit: int = Query(200, ge=1, le=500),
    _: AppUser = Depends(control),
    db: Session = Depends(get_db),
):
    return svc.reports(db, status=estado, limit=limit)


@router.patch("/reportes/{folio}", response_model=ControlReport,
              summary="Corregir clasificación, prioridad, ente o estado («referred» = Remitido a ...)",
              responses={**_ERRORS, 404: {"description": "No existe el reporte"}})
def update_report(folio: str, body: ControlReportPatch, user: AppUser = Depends(control),
                  db: Session = Depends(get_db)):
    try:
        out = svc.update_report(db, user, folio, body)
    except DeliveryError as exc:
        db.rollback()
        raise _http(exc) from exc
    db.commit()
    return out


@router.get("/disputas", response_model=list[ControlDispute],
            summary="Disputas «No lo recibí» (vencidas sin respuesta primero)", responses=_ERRORS)
def disputes(limit: int = Query(200, ge=1, le=500), _: AppUser = Depends(control), db: Session = Depends(get_db)):
    return svc.disputes(db, limit)


@router.get("/duplicados", response_model=list[ControlDuplicate],
            summary="Duplicados registrados con justificación", responses=_ERRORS)
def duplicates(limit: int = Query(200, ge=1, le=500), _: AppUser = Depends(control),
               db: Session = Depends(get_db)):
    return svc.justified_duplicates(db, limit)


@router.get("/riesgo-entidades", response_model=list[RiskEntity],
            summary="Indicador de riesgo: (disputas + reportes) ÷ entregas", responses=_ERRORS)
def risk(_: AppUser = Depends(control), db: Session = Depends(get_db)):
    return svc.risk_entities(db)


@router.post(
    "/identidad/{tipo}/{folio}/revelar",
    response_model=RevealOut,
    summary="«Ver identidad» de UN registro (motivo obligatorio, queda en la bitácora)",
    description="`tipo`: entrega (folio ENT), solicitud (folio SOL) o duplicado (id de la alerta).",
    responses={**_ERRORS, 404: {"description": "Registro o bóveda inexistente"},
               422: {"description": "Falta el motivo"}},
)
def reveal(tipo: Literal["entrega", "solicitud", "duplicado"], folio: str, body: RevealIn, response: Response,
           user: AppUser = Depends(control), db: Session = Depends(get_db)):
    response.headers["Cache-Control"] = "no-store"
    response.headers["Pragma"] = "no-cache"
    try:
        out = svc.reveal_identity(db, user, tipo, folio, body.reason)
    except DeliveryError as exc:
        db.rollback()
        raise _http(exc) from exc
    db.commit()
    return out
