"""Consulta ciudadana sin cuenta, «Mi espacio» y «Sí lo recibí» (Flujo 1, Vistas 1.1 y 1.2)."""

from datetime import UTC, datetime

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_citizen, get_db
from app.core.citizen_token import issue_citizen_token
from app.models import Person
from app.schemas.citizen import CitizenDelivery, CitizenSpace, ConsultaIn, ConsultaOut
from app.services import citizen as svc

router = APIRouter(prefix="/api/v1", tags=["ciudadano"])

_SESSION_ERRORS = {401: {"description": "Sin sesión ciudadana, token inválido o vencido (15 min)"}}


def _client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for", "")
    first = forwarded.split(",")[0].strip()
    if first:
        return first
    return request.client.host if request.client else "desconocida"


def _http(exc: svc.CitizenError) -> HTTPException:
    return HTTPException(status_code=exc.status_code, detail=exc.message)


@router.post(
    "/consulta",
    response_model=ConsultaOut,
    summary="Consultar apoyos con documento y fecha de expedición (sin cuenta)",
    responses={
        404: {"description": "Mensaje genérico: no revela si el documento existe"},
        429: {"description": "Más de 5 intentos fallidos en 15 minutos desde la misma red"},
    },
)
def consulta(body: ConsultaIn, request: Request, db: Session = Depends(get_db)):
    try:
        person = svc.lookup(
            db, doc_type=body.doc_type, doc_number=body.doc_number, issue_date=body.issue_date,
            ip=_client_ip(request),
        )
    except svc.CitizenError as exc:
        db.commit()  # el intento fallido debe quedar contado
        raise _http(exc) from exc
    token, expires_at = issue_citizen_token(person.person_key)
    space = svc.build_space(db, person, expires_at)
    return ConsultaOut(**space.model_dump(), citizen_token=token)


@router.get(
    "/mi-espacio",
    response_model=CitizenSpace,
    summary="Recargar Mi espacio con el token ciudadano",
    responses=_SESSION_ERRORS,
)
def mi_espacio(claims: dict = Depends(get_current_citizen), db: Session = Depends(get_db)):
    person = db.get(Person, claims["sub"])
    if person is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, detail="Tu sesión no es válida. Vuelve a consultar.")
    return svc.build_space(db, person, datetime.fromtimestamp(claims["exp"], UTC))


@router.post(
    "/mis-entregas/{folio}/confirmar",
    response_model=CitizenDelivery,
    summary="«Sí lo recibí»: confirmar una entrega propia",
    responses={
        **_SESSION_ERRORS,
        404: {"description": "La entrega no existe o no es de esta persona"},
        409: {"description": "La entrega no está activa (ya confirmada, en disputa o cancelada)"},
    },
)
def confirmar_entrega(folio: str, claims: dict = Depends(get_current_citizen), db: Session = Depends(get_db)):
    try:
        delivery = svc.confirm_delivery(db, person_key=claims["sub"], folio=folio)
    except svc.CitizenError as exc:
        raise _http(exc) from exc
    db.commit()
    return delivery
