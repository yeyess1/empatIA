"""Registro único del comerciante (Vista 1.5), catálogos y municipios para formulario y chat."""

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from fastapi.exceptions import RequestValidationError
from sqlalchemy.orm import Session

from app.api.citizen import client_ip
from app.api.deps import get_current_citizen, get_db, get_optional_user
from app.api.errors import SpanishValidationRoute
from app.core.citizen_token import issue_citizen_token
from app.models import AppUser
from app.schemas.registration import CatalogsOut, MunicipalityOut, RegistrationCertificate, RegistrationIn, RegistrationOut
from app.services import registration as svc
from app.services.citizen import CitizenError

router = APIRouter(prefix="/api/v1", tags=["registro"], route_class=SpanishValidationRoute)


@router.get("/catalogos", response_model=CatalogsOut, summary="Catálogos con etiquetas en español (formulario y chat)")
def catalogos():
    return svc.catalogs()


@router.get("/municipios", response_model=list[MunicipalityOut], summary="Municipios del MVP con sus comunas")
def municipios(
    con_geometria: bool = Query(False, description="Incluir centroide y geometría GeoJSON de cada comuna"),
    db: Session = Depends(get_db),
):
    return svc.municipalities(db, with_geometry=con_geometria)


@router.post(
    "/registro",
    response_model=RegistrationOut,
    status_code=status.HTTP_201_CREATED,
    summary="Registrar al comerciante y una unidad productiva (formulario, chat o gestor en campo)",
    description=(
        "Público. Si llega `Authorization: Bearer <token de Supabase>` de un usuario de entidad "
        "(operador o administrador), el registro queda con origen `field_agent` y su usuario. "
        "Un `citizen_token` en Authorization se ignora."
    ),
    responses={
        401: {"description": "Token de entidad inválido o vencido"},
        403: {"description": "El usuario de entidad no tiene un rol que pueda registrar"},
        409: {"description": "Mensaje genérico: los datos no coinciden con un registro existente"},
        422: {"description": "Datos incompletos o no válidos (mensajes en español por campo)"},
        429: {"description": "Más de 5 intentos fallidos en 15 minutos desde la misma red"},
    },
)
def registrar(
    body: RegistrationIn,
    request: Request,
    agent: AppUser | None = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    try:
        unit, person = svc.register(db, body, ip=client_ip(request), agent=agent)
    except svc.RegistrationValidationError as exc:
        db.rollback()
        raise RequestValidationError(exc.errors) from None
    except CitizenError as exc:
        if exc.status_code == 409:
            db.commit()  # el intento fallido debe quedar contado
        else:
            db.rollback()
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc
    certificate = svc.certificate(db, unit, person)
    db.commit()
    token, expires_at = issue_citizen_token(person.person_key)
    return RegistrationOut(**certificate.model_dump(), citizen_token=token, session_expires_at=expires_at)


@router.get(
    "/registro/{folio}",
    response_model=RegistrationCertificate,
    summary="Constancia de registro de una unidad productiva propia (citizen_token)",
    responses={
        401: {"description": "Sin sesión ciudadana, token inválido o vencido (15 min)"},
        404: {"description": "El registro no existe o no es de esta persona"},
    },
)
def constancia(folio: str, claims: dict = Depends(get_current_citizen), db: Session = Depends(get_db)):
    try:
        return svc.own_certificate(db, person_key=claims["sub"], folio=folio)
    except CitizenError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc
