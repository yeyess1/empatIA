"""Ofertas de apoyo de la entidad (Flujo 11, Vista 2.8) y sugerencia de beneficiarios (Vista 2.9).

Solo entity_operator y entity_admin, siempre sobre programas de su propia entidad.
"""

import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.api.deps import get_db, require_roles
from app.models import AppUser
from app.schemas.offers import OfferCreate, OfferOut, OfferPatch, SuggestionsOut
from app.services import offers as svc

router = APIRouter(prefix="/api/v1/ofertas", tags=["ofertas"])

operator = require_roles("entity_operator", "entity_admin")

_ERRORS = {401: {"description": "Sin sesión"}, 403: {"description": "Sin permisos o sin entidad"}}
_OWN = {**_ERRORS, 404: {"description": "La oferta no existe o no es de su entidad"}}


def _http(exc: svc.OfferError) -> HTTPException:
    return HTTPException(exc.status_code, detail=exc.message)


@router.post("", response_model=OfferOut, status_code=status.HTTP_201_CREATED,
             summary="Publicar una oferta de apoyo de mi entidad",
             responses={**_ERRORS, 422: {"description": "Datos no válidos, comunas de otro municipio o fuera del convenio"}})
def crear_oferta(body: OfferCreate, user: AppUser = Depends(operator), db: Session = Depends(get_db)):
    try:
        offer = svc.create_offer(db, user, body)
    except svc.OfferError as exc:
        db.rollback()
        raise _http(exc) from exc
    db.commit()
    return offer


@router.get("", response_model=list[OfferOut], summary="Ofertas (programas) de mi entidad", responses=_ERRORS)
def listar_ofertas(user: AppUser = Depends(operator), db: Session = Depends(get_db)):
    try:
        return svc.list_offers(db, user)
    except svc.OfferError as exc:
        raise _http(exc) from exc


@router.patch("/{offer_id}", response_model=OfferOut, summary="Abrir/cerrar, cambiar cupos o fecha final",
              responses={**_OWN, 422: {"description": "Cambio no válido"}})
def actualizar_oferta(offer_id: uuid.UUID, body: OfferPatch, user: AppUser = Depends(operator),
                      db: Session = Depends(get_db)):
    try:
        offer = svc.update_offer(db, user, offer_id, body)
    except svc.OfferError as exc:
        db.rollback()
        raise _http(exc) from exc
    db.commit()
    return offer


@router.get("/{offer_id}/sugerencias", response_model=SuggestionsOut,
            summary="Comerciantes registrados sin apoyo sugeridos para la oferta (la entidad decide)", responses=_OWN)
def sugerencias(offer_id: uuid.UUID, user: AppUser = Depends(operator), db: Session = Depends(get_db)):
    try:
        return svc.suggestions(db, user, offer_id)
    except svc.OfferError as exc:
        raise _http(exc) from exc
