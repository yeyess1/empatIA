"""Lado ciudadano de las solicitudes: ofertas abiertas, borrador compartido y envío con constancia.

Flujo 2 pasos 4-8, Vistas 1.3 y 1.4. El envío solo lo hace el botón Enviar (POST /solicitudes):
el chat no tiene herramienta para enviar.
"""

import uuid

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.exceptions import RequestValidationError
from sqlalchemy.orm import Session

from app.api.deps import get_current_citizen, get_db
from app.api.errors import SpanishValidationRoute
from app.schemas.requests import (
    DraftCreate, DraftOut, DraftPatch, ProgramOffer, RequestCertificate, RequestStatusOut, RequestSubmit,
)
from app.services import requests as svc
from app.services.citizen import CitizenError
from app.services.registration import RegistrationValidationError

router = APIRouter(prefix="/api/v1", tags=["solicitudes"], route_class=SpanishValidationRoute)

_SESSION = {401: {"description": "Sin sesión ciudadana, token inválido o vencido (15 min)"}}
_DRAFT_ERRORS = {
    **_SESSION,
    404: {"description": "El borrador no existe o no es de esta persona"},
    410: {"description": "El borrador venció (7 días)"},
}


def _http(exc: CitizenError) -> HTTPException:
    return HTTPException(status_code=exc.status_code, detail=exc.message)


@router.get(
    "/programas",
    response_model=list[ProgramOffer],
    summary="Ofertas abiertas y vigentes hoy (público; tarjetas de programas del chat)",
    responses={404: {"description": "Municipio fuera de EmpatIA"}, 422: {"description": "Tipo de apoyo no válido"}},
)
def programas(
    municipio: str | None = Query(None, description="Código DIVIPOLA o nombre (p. ej. 66001 o Pereira)"),
    tipo: str | None = Query(None, description="Tipo de apoyo (p. ej. working_capital)"),
    db: Session = Depends(get_db),
):
    try:
        return svc.open_programs(db, municipio=municipio, tipo=tipo)
    except CitizenError as exc:
        raise _http(exc) from exc


@router.post(
    "/borradores",
    response_model=DraftOut,
    status_code=status.HTTP_201_CREATED,
    summary="Crear el borrador de una solicitud (chat o formulario)",
    responses=_SESSION,
)
def crear_borrador(body: DraftCreate, claims: dict = Depends(get_current_citizen), db: Session = Depends(get_db)):
    draft = svc.create_draft(db, person_key=claims["sub"], origin=body.origin)
    db.commit()
    return draft


@router.get("/borradores/{draft_id}", response_model=DraftOut, summary="Ver el borrador, campos faltantes y paso",
            responses=_DRAFT_ERRORS)
def ver_borrador(draft_id: uuid.UUID, claims: dict = Depends(get_current_citizen), db: Session = Depends(get_db)):
    try:
        return svc.draft_out(db, svc.get_draft(db, person_key=claims["sub"], draft_id=draft_id))
    except CitizenError as exc:
        raise _http(exc) from exc


@router.patch(
    "/borradores/{draft_id}",
    response_model=DraftOut,
    summary="Actualizar campos del borrador (chat o formulario); el servidor valida contra catálogos",
    description=(
        "Campos parciales: los que no se envían se conservan; `null` borra el campo. Cada campo guarda "
        "su origen en `field_sources` para marcar «desde el chat». No admite cédula, fecha ni celular."
    ),
    responses={**_DRAFT_ERRORS, 422: {"description": "Valor fuera de catálogo o no válido (mensaje por campo)"}},
)
def actualizar_borrador(
    draft_id: uuid.UUID, body: DraftPatch, claims: dict = Depends(get_current_citizen), db: Session = Depends(get_db),
):
    try:
        draft = svc.update_draft(db, person_key=claims["sub"], draft_id=draft_id, patch=body)
    except RegistrationValidationError as exc:
        db.rollback()
        raise RequestValidationError(exc.errors) from None
    except CitizenError as exc:
        db.rollback()
        raise _http(exc) from exc
    db.commit()
    return draft


@router.post(
    "/solicitudes",
    response_model=RequestCertificate,
    status_code=status.HTTP_201_CREATED,
    summary="Enviar la solicitud (solo el botón Enviar) y obtener la constancia",
    responses={
        **_DRAFT_ERRORS,
        409: {"description": "No está registrado, o ya tiene una solicitud abierta del mismo tipo (con su folio)"},
        422: {"description": "Borrador incompleto, celular no válido o sin autorización"},
    },
)
def enviar_solicitud(body: RequestSubmit, claims: dict = Depends(get_current_citizen), db: Session = Depends(get_db)):
    try:
        certificate = svc.submit(db, person_key=claims["sub"], body=body)
    except RegistrationValidationError as exc:
        db.rollback()
        raise RequestValidationError(exc.errors) from None
    except CitizenError as exc:
        db.rollback()
        raise _http(exc) from exc
    db.commit()
    return certificate


@router.get(
    "/solicitudes/{folio}",
    response_model=RequestStatusOut,
    summary="Estado y línea de tiempo de una solicitud propia",
    responses={**_SESSION, 404: {"description": "La solicitud no existe o no es de esta persona"}},
)
def estado_solicitud(folio: str, claims: dict = Depends(get_current_citizen), db: Session = Depends(get_db)):
    try:
        return svc.request_status(db, person_key=claims["sub"], folio=folio)
    except CitizenError as exc:
        raise _http(exc) from exc
