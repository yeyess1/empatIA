"""Puntos de atención presencial sugeridos para la entidad (menú «Presencial»)."""

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.api.deps import get_db, require_roles
from app.models import AppUser
from app.schemas.presential import PresentialDepartmentOut, PresentialFeatureCollection, PresentialOptimizeIn
from app.services import presential as svc

router = APIRouter(prefix="/api/v1/atencion-presencial", tags=["atención presencial"])

operator = require_roles("entity_operator", "entity_admin")

_ERRORS = {401: {"description": "Sin sesión"}, 403: {"description": "Sin permisos"}}


@router.get("/departamentos", response_model=list[PresentialDepartmentOut],
            summary="Departamentos con municipios de baja conectividad (encuesta TIC MinTIC)", responses=_ERRORS)
def get_departments(user: AppUser = Depends(operator)):
    return svc.list_departments()


@router.post("/optimizar", response_model=PresentialFeatureCollection,
             summary="Sugiere dónde ubicar K puntos de atención presencial en un departamento",
             responses={**_ERRORS, 404: {"description": "Departamento sin datos de conectividad"}})
def post_optimize(body: PresentialOptimizeIn, user: AppUser = Depends(operator), db: Session = Depends(get_db)):
    try:
        return svc.optimize(db, body.department_name, body.points)
    except ValueError as exc:
        raise HTTPException(404, detail=str(exc)) from exc
