"""Bandeja de solicitudes, ficha del caso, revisión y «Marcar como entregada» (Flujo 3, Vista 2.5).

Solo usuarios de la entidad (operador o administrador) y solo sobre solicitudes de sus programas.
"""

import uuid

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session

from app.api.deps import get_db, require_roles
from app.api.errors import SpanishValidationRoute
from app.models import AppUser
from app.schemas.casework import CaseFile, DeliverIn, DeliverOut, InboxPage, RequestStatus, ReviewIn, ReviewOut
from app.schemas.deliveries import DuplicateAlertOut
from app.services import casework as svc
from app.services import deliveries as delivery_svc

router = APIRouter(prefix="/api/v1", tags=["bandeja de solicitudes"], route_class=SpanishValidationRoute)

operator = require_roles("entity_operator", "entity_admin")

_ERRORS = {
    401: {"description": "Sin sesión"},
    403: {"description": "Sin permisos o sin entidad"},
    404: {"description": "La solicitud no es de un programa de su entidad"},
}


def _entity(db: Session, user: AppUser):
    try:
        return delivery_svc.get_entity(db, user)
    except delivery_svc.DeliveryError as exc:
        raise HTTPException(exc.status_code, detail=exc.message) from exc


@router.get("/bandeja/solicitudes", response_model=InboxPage, summary="Bandeja de solicitudes de la entidad",
            responses=_ERRORS)
def inbox(
    estado: RequestStatus | None = Query(None, description="Estado (received, in_review, approved, ...)"),
    programa: uuid.UUID | None = Query(None, description="Id del programa"),
    comuna: uuid.UUID | None = Query(None, description="Id de la comuna"),
    limit: int = Query(50, ge=1, le=500),
    offset: int = Query(0, ge=0),
    user: AppUser = Depends(operator),
    db: Session = Depends(get_db),
):
    return svc.inbox(db, _entity(db, user), status=estado, program_id=programa, comuna_id=comuna,
                     limit=limit, offset=offset)


@router.get("/solicitudes/{folio}/ficha", response_model=CaseFile,
            summary="Ficha del caso (queda en el log de visualizaciones)", responses=_ERRORS)
def case_file(folio: str, user: AppUser = Depends(operator), db: Session = Depends(get_db)):
    entity = _entity(db, user)
    try:
        out = svc.case_file(db, entity, user, folio)
    except delivery_svc.DeliveryError as exc:
        raise HTTPException(exc.status_code, detail=exc.message) from exc
    db.commit()
    return out


@router.post("/solicitudes/{folio}/revision", response_model=ReviewOut,
             summary="Decidir la solicitud con la lista de verificación",
             responses={**_ERRORS, 409: {"description": "La solicitud ya fue decidida"},
                        422: {"description": "Rechazo sin motivo"}})
def review(folio: str, body: ReviewIn, user: AppUser = Depends(operator), db: Session = Depends(get_db)):
    entity = _entity(db, user)
    try:
        out = svc.review(db, entity, user, folio, checklist=body.checklist, decision=body.decision,
                         reason=body.reason)
    except delivery_svc.DeliveryError as exc:
        db.rollback()
        raise HTTPException(exc.status_code, detail=exc.message) from exc
    db.commit()
    return out


@router.post(
    "/solicitudes/{folio}/entregar",
    response_model=DeliverOut,
    status_code=status.HTTP_201_CREATED,
    summary="«Marcar como entregada»: crea la entrega ligada a la solicitud aprobada",
    responses={
        **_ERRORS,
        409: {"model": DuplicateAlertOut,
              "description": "La persona ya recibió este tipo de apoyo (alerta de duplicado), "
                             "o la solicitud no está aprobada (detail)"},
        422: {"description": "Datos de la entrega no válidos"},
    },
)
def deliver(folio: str, body: DeliverIn, user: AppUser = Depends(operator), db: Session = Depends(get_db)):
    entity = _entity(db, user)
    try:
        result = svc.deliver(db, entity, user, folio, amount_cop=body.amount_cop, delivered_at=body.delivered_at,
                             receipt_code=(body.receipt_code or "").strip() or None, details=body.details)
    except delivery_svc.DeliveryError as exc:
        db.rollback()
        raise HTTPException(exc.status_code, detail=exc.message) from exc
    db.commit()
    if isinstance(result, delivery_svc.DuplicateDetected):
        return JSONResponse(status_code=status.HTTP_409_CONFLICT, content=delivery_svc.duplicate_out(result))
    return result
