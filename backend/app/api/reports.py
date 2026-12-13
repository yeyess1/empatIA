"""«No lo recibí», reportes ciudadanos y alertas de la entidad (Flujo 5, Vistas 1.2 y 2.7)."""

import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.api.deps import get_current_citizen, get_db, require_roles
from app.api.errors import SpanishValidationRoute
from app.core.citizen_token import CitizenTokenError, decode_citizen_token
from app.models import AppUser
from app.schemas.reports import (
    DisputeCreatedOut, DisputeIn, DisputeResponseIn, DisputeResponseOut, EntityAlertsOut, ReportIn, ReportOut,
    ReportPatch,
)
from app.services import deliveries as delivery_svc
from app.services import reports as svc
from app.services.citizen import CitizenError

router = APIRouter(prefix="/api/v1", tags=["reportes y disputas"], route_class=SpanishValidationRoute)

operator = require_roles("entity_operator", "entity_admin")

_SESSION = {401: {"description": "Sin sesión ciudadana, token inválido o vencido (15 min)"}}
_ENTITY = {401: {"description": "Sin sesión"}, 403: {"description": "Sin permisos o sin entidad"}}

_optional_bearer = HTTPBearer(auto_error=False, description="citizen_token opcional (reporte con datos)")


def optional_citizen(credentials: HTTPAuthorizationCredentials | None = Depends(_optional_bearer)) -> dict | None:
    """Reporte anónimo sin token → None. Con token inválido o vencido → 401."""
    if credentials is None or not credentials.credentials:
        return None
    try:
        return decode_citizen_token(credentials.credentials)
    except CitizenTokenError as exc:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, detail=exc.message) from exc


def _http(exc: CitizenError | delivery_svc.DeliveryError) -> HTTPException:
    return HTTPException(status_code=exc.status_code, detail=exc.message)


def _entity(db: Session, user: AppUser):
    try:
        return delivery_svc.get_entity(db, user)
    except delivery_svc.DeliveryError as exc:
        raise _http(exc) from exc


# --- Ciudadano -------------------------------------------------------------------------------


@router.post(
    "/mis-entregas/{folio}/disputa",
    response_model=DisputeCreatedOut,
    status_code=status.HTTP_201_CREATED,
    summary="«No lo recibí»: crea el reporte y deja la entrega en disputa",
    responses={**_SESSION, 404: {"description": "La entrega no es de esta persona"},
               409: {"description": "La entrega ya está en disputa o cancelada"}},
)
def dispute(folio: str, body: DisputeIn | None = None, claims: dict = Depends(get_current_citizen),
            db: Session = Depends(get_db)):
    try:
        out = svc.dispute_delivery(db, person_key=claims["sub"], folio=folio, comment=body.comment if body else None)
    except CitizenError as exc:
        db.rollback()
        raise _http(exc) from exc
    db.commit()
    return out


@router.post(
    "/reportes",
    response_model=ReportOut,
    status_code=status.HTTP_201_CREATED,
    summary="Reportar una irregularidad (anónimo sin token o con citizen_token)",
    responses={401: {"description": "Token ciudadano inválido, o delivery_folio sin sesión"},
               404: {"description": "La entrega no es de esta persona"},
               422: {"description": "Datos no válidos"}},
)
def create_report(body: ReportIn, claims: dict | None = Depends(optional_citizen), db: Session = Depends(get_db)):
    try:
        report = svc.create_report(db, person_key=claims["sub"] if claims else None, data=body)
    except CitizenError as exc:
        db.rollback()
        raise _http(exc) from exc
    db.commit()
    return svc.report_out(db, report, f"Recibimos tu reporte {report.folio}. Guarda este código para consultarlo.")


@router.get("/reportes/{folio}", response_model=ReportOut, summary="Etapa de un reporte propio",
            responses={**_SESSION, 404: {"description": "El reporte no es de esta persona"}})
def get_report(folio: str, claims: dict = Depends(get_current_citizen), db: Session = Depends(get_db)):
    try:
        return svc.report_out(db, svc.own_report(db, person_key=claims["sub"], folio=folio))
    except CitizenError as exc:
        raise _http(exc) from exc


@router.patch("/reportes/{folio}", response_model=ReportOut,
              summary="Completar un reporte propio (p. ej. contar más tras «No lo recibí»)",
              responses={**_SESSION, 404: {"description": "El reporte no es de esta persona"},
                         409: {"description": "El reporte está cerrado"}})
def patch_report(folio: str, body: ReportPatch, claims: dict = Depends(get_current_citizen),
                 db: Session = Depends(get_db)):
    try:
        report = svc.complete_report(db, person_key=claims["sub"], folio=folio, patch=body)
    except CitizenError as exc:
        db.rollback()
        raise _http(exc) from exc
    db.commit()
    return svc.report_out(db, report, "Agregamos tu información al reporte.")


# --- Entidad ---------------------------------------------------------------------------------


@router.get("/alertas", response_model=EntityAlertsOut,
            summary="Alertas de la entidad: disputas, duplicados pendientes y avisos de reportes (sin texto)",
            responses=_ENTITY)
def alerts(user: AppUser = Depends(operator), db: Session = Depends(get_db)):
    return svc.entity_alerts(db, _entity(db, user))


@router.post("/disputas/{dispute_id}/respuesta", response_model=DisputeResponseOut,
             summary="Responder una disputa «No lo recibí»",
             responses={**_ENTITY, 404: {"description": "La disputa no es de su entidad"},
                        409: {"description": "Ya fue respondida"}})
def respond(dispute_id: uuid.UUID, body: DisputeResponseIn, user: AppUser = Depends(operator),
            db: Session = Depends(get_db)):
    entity = _entity(db, user)
    try:
        out = svc.respond_dispute(db, entity, user, dispute_id, response=body.response, status=body.status)
    except delivery_svc.DeliveryError as exc:
        db.rollback()
        raise _http(exc) from exc
    db.commit()
    return out
