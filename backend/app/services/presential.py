"""Puntos de atención presencial: une el modelo (app/ai/presential_points.py) con conteos de la BD.

`new_requests` = solicitudes creadas en los últimos 30 días por municipio (divipola), contadas por el
municipio de la unidad productiva. Solo conteos agregados: ningún dato personal sale de aquí.
"""

import logging

from sqlalchemy import text
from sqlalchemy.orm import Session

from app.ai import presential_points as model

log = logging.getLogger(__name__)

_NEW_REQUESTS_SQL = text(
    """
    SELECT pu.municipality_code AS code, COUNT(*) AS n
    FROM request r
    JOIN productive_unit pu ON r.productive_unit_id = pu.id
    WHERE r.created_at >= now() - interval '30 days'
      AND left(pu.municipality_code, 2) = ANY(:prefixes)
    GROUP BY pu.municipality_code
    """
)


def _department_prefixes(department_name: str) -> list[str]:
    # Lanza ValueError (en español) si el departamento no tiene datos.
    return sorted({r["divipola_code"][:2] for r in model._department_rows(department_name)})


def new_requests_by_municipality(db: Session, department_name: str) -> dict[str, int]:
    """Solicitudes nuevas (30 días) por municipio del departamento. Si la consulta falla → {}."""
    prefixes = _department_prefixes(department_name)
    try:
        with db.begin_nested():
            rows = db.execute(_NEW_REQUESTS_SQL, {"prefixes": prefixes}).all()
    except Exception:  # noqa: BLE001 — el modelo funciona solo con las menciones
        log.warning("No se pudieron contar las solicitudes nuevas; se usan solo las menciones", exc_info=True)
        return {}
    return {str(code): int(n) for code, n in rows if code}


def list_departments() -> list[dict]:
    return model.list_departments()


def optimize(db: Session, department_name: str, points: int) -> dict:
    """Lanza ValueError si el departamento no existe en los datos de conectividad."""
    new_requests = new_requests_by_municipality(db, department_name)
    return model.optimize(department_name, points, new_requests)
