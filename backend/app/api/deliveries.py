"""Registro individual de entregas con alerta de duplicado antes de guardar (Flujo 4, Vista 2.6).

Todo se filtra por la entidad del usuario. Un duplicado responde 409 con la alerta y sin revelar
de qué entidad es la entrega previa; la entidad decide «Cancelar» o «Registrar de todas formas».
"""

import uuid
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session

from app.api.deps import get_db, require_roles
from app.api.errors import SpanishValidationRoute
from app.models import AppUser
from app.schemas.deliveries import (
    AlertDecisionOut, DeliveryCreateIn, DeliveryOut, DeliveryPage, DeliveryStatus, DuplicateAlertOut, SupportType,
)
from app.services import deliveries as svc

router = APIRouter(prefix="/api/v1/entregas", tags=["entregas"], route_class=SpanishValidationRoute)
alerts_router = APIRouter(prefix="/api/v1/alertas-duplicado", tags=["entregas"])

operator = require_roles("entity_operator", "entity_admin")

_ERRORS = {
    401: {"description": "Sin sesión"},
    403: {"description": "Sin permisos o entidad no habilitada"},
    404: {"description": "No encontrado en su entidad"},
}


def _http(exc: svc.DeliveryError) -> HTTPException:
    return HTTPException(status_code=exc.status_code, detail=exc.message)


def _entity(db: Session, user: AppUser):
    try:
        return svc.get_entity(db, user)
    except svc.DeliveryError as exc:
        raise _http(exc) from exc


@router.post(
    "",
    response_model=DeliveryOut,
    status_code=status.HTTP_201_CREATED,
    summary="Registrar una entrega (revisa duplicados antes de guardar)",
    responses={
        **_ERRORS,
        409: {"model": DuplicateAlertOut,
              "description": "La persona ya recibió este tipo de apoyo: no se creó la entrega. "
                             "También si la alerta enviada ya fue resuelta (detail)."},
        422: {"description": "Datos no válidos (detail en español)"},
    },
)
def create_delivery(data: DeliveryCreateIn, user: AppUser = Depends(operator), db: Session = Depends(get_db)):
    entity = _entity(db, user)
    try:
        result = svc.register_delivery(db, entity, user, data)
    except svc.DeliveryError as exc:
        raise _http(exc) from exc
    db.commit()
    if isinstance(result, svc.DuplicateDetected):
        return JSONResponse(status_code=status.HTTP_409_CONFLICT, content=svc.duplicate_out(result))
    return svc.delivery_out(db, entity, result)


@router.get("", response_model=DeliveryPage, summary="Entregas de la entidad (documento enmascarado)",
            responses=_ERRORS)
def list_deliveries(
    program_id: uuid.UUID | None = Query(None),
    support_type: SupportType | None = Query(None),
    status_: DeliveryStatus | None = Query(None, alias="status"),
    limit: int = Query(50, ge=1, le=500),
    offset: int = Query(0, ge=0),
    user: AppUser = Depends(operator),
    db: Session = Depends(get_db),
):
    return svc.list_deliveries(db, _entity(db, user), program_id=program_id, support_type=support_type,
                               status=status_, limit=limit, offset=offset)


@router.get("/{folio}", response_model=DeliveryOut, summary="Detalle de una entrega (queda en el log de visualizaciones)",
            responses=_ERRORS)
def get_delivery(folio: str, user: AppUser = Depends(operator), db: Session = Depends(get_db)):
    entity = _entity(db, user)
    try:
        delivery = svc.get_delivery(db, entity, folio)
    except svc.DeliveryError as exc:
        raise _http(exc) from exc
    svc.log_view(db, user, delivery)
    db.commit()
    return svc.delivery_out(db, entity, delivery)


@alerts_router.post(
    "/{alert_id}/cancelar",
    response_model=AlertDecisionOut,
    summary="«Cancelar» una alerta de duplicado: no se registra y cuenta como duplicado evitado",
    responses={**_ERRORS, 409: {"description": "La alerta ya fue resuelta"}},
)
def cancel_alert(alert_id: uuid.UUID, user: AppUser = Depends(operator), db: Session = Depends(get_db)):
    entity = _entity(db, user)
    try:
        alert = svc.cancel_alert(db, entity, user, alert_id)
    except svc.DeliveryError as exc:
        raise _http(exc) from exc
    db.commit()
    return svc.alert_decision_out(alert)
