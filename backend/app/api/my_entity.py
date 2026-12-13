"""«Mi entidad»: encabezado legal automático, programas abiertos y cifras de inicio (Vistas 2.3 y 2.6)."""

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.api.deps import get_db, require_roles
from app.models import AppUser
from app.schemas.deliveries import EntitySummaryOut, MyEntityOut
from app.services import deliveries as svc

router = APIRouter(prefix="/api/v1/mi-entidad", tags=["mi entidad"])

operator = require_roles("entity_operator", "entity_admin")

_ERRORS = {401: {"description": "Sin sesión"}, 403: {"description": "Sin permisos o sin entidad"}}


def _entity(db: Session, user: AppUser):
    try:
        return svc.get_entity(db, user)
    except svc.DeliveryError as exc:
        raise HTTPException(exc.status_code, detail=exc.message) from exc


@router.get("", response_model=MyEntityOut, summary="Encabezado de la entidad, convenio y programas abiertos",
            responses=_ERRORS)
def get_my_entity(user: AppUser = Depends(operator), db: Session = Depends(get_db)):
    return svc.my_entity(db, _entity(db, user))


@router.get("/resumen", response_model=EntitySummaryOut, summary="Cifras de «Inicio de la entidad»",
            responses=_ERRORS)
def get_summary(user: AppUser = Depends(operator), db: Session = Depends(get_db)):
    return svc.entity_summary(db, _entity(db, user))
