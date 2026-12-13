"""Tablero público «Cómo se usan los recursos» (Flujo 7, Módulo 4). Sin sesión.

Solo agregados por comuna; grupos con menos de 10 personas tras los filtros salen como «<10».
"""

import uuid

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.api.deps import get_db
from app.schemas.dashboard import ComunaFeatureCollection, DashboardOut
from app.services import dashboard as svc

router = APIRouter(prefix="/api/v1/tablero", tags=["tablero público"])

_ERRORS = {
    404: {"description": "Municipio, comuna o entidad no encontrados"},
    422: {"description": "Tipo de apoyo no válido o comuna de otro municipio"},
}


def _scope(
    db: Session = Depends(get_db),
    municipio: str | None = Query(None, description="Código DIVIPOLA o nombre (p. ej. 66001 o Pereira)"),
    entidad: uuid.UUID | None = Query(None, description="Id de la entidad que entrega"),
    tipo: str | None = Query(None, description="Tipo de apoyo (p. ej. working_capital)"),
    comuna: uuid.UUID | None = Query(
        None, description="Id de la comuna. Acota indicadores, barras y programas; la tabla y el mapa siguen "
                          "mostrando toda la ciudad. Sin municipio, se toma el de la comuna"),
) -> svc.Scope:
    try:
        return svc.resolve_scope(db, municipio=municipio, entidad=entidad, tipo=tipo, comuna=comuna)
    except svc.DashboardError as exc:
        raise HTTPException(exc.status_code, detail=exc.message) from exc


@router.get("", response_model=DashboardOut, summary="Resumen, indicadores, barras, programas y tabla por comuna",
            responses=_ERRORS)
def tablero(scope: svc.Scope = Depends(_scope), db: Session = Depends(get_db)):
    return svc.dashboard(db, scope)


@router.get("/mapa", response_model=ComunaFeatureCollection,
            summary="GeoJSON de comunas con agregados protegidos (mapa coroplético)", responses=_ERRORS)
def tablero_mapa(scope: svc.Scope = Depends(_scope), db: Session = Depends(get_db)):
    return svc.dashboard_map(db, scope)
