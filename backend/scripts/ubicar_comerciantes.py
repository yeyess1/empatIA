"""Ubica a los comerciantes sintéticos dentro del polígono real de su comuna (idempotente, semilla fija).

Para cada productive_unit con is_synthetic = true asigna reference_point = punto aleatorio dentro del
polígono de SU comuna (no cambia la comuna). Muestreo por rechazo dentro del polígono encogido hacia
adentro (~45 m) para no caer en el borde; si la comuna es tan angosta que el encogido queda vacío, se usa
el polígono completo. La semilla depende del folio, así cada comerciante cae siempre en el mismo punto
aunque se agreguen o quiten otros.

Uso (desde backend/):  make ubicar   o   .venv/bin/python -m scripts.ubicar_comerciantes
Correr después de `make comunas-reales`. Usa DATABASE_URL_DIRECT (session pooler).
"""

from __future__ import annotations

import random
import sys

from shapely import wkb
from shapely.geometry import Point
from shapely.geometry.base import BaseGeometry
from shapely.prepared import prep
from sqlalchemy import create_engine, text
from sqlalchemy.pool import NullPool

from app.core.config import settings

SEED = 20260810
INSET_DEG = 0.0004  # ~45 m en latitudes de Colombia
MIN_INNER_RATIO = 0.15  # si el encogido conserva menos del 15 % del área, se usa el polígono completo
MAX_TRIES = 10_000


def sampling_area(geom: BaseGeometry) -> BaseGeometry:
    inner = geom.buffer(-INSET_DEG)
    if inner.is_empty or inner.area < MIN_INNER_RATIO * geom.area:
        return geom
    return inner


def random_point(area: BaseGeometry, rng: random.Random) -> Point:
    prepared = prep(area)
    xmin, ymin, xmax, ymax = area.bounds
    for _ in range(MAX_TRIES):
        p = Point(rng.uniform(xmin, xmax), rng.uniform(ymin, ymax))
        if prepared.contains(p):
            return p
    return area.representative_point()


def main() -> int:
    engine = create_engine(settings.database_url_direct, poolclass=NullPool)
    with engine.begin() as conn:
        comunas = {
            r.id: sampling_area(wkb.loads(bytes(r.geom)))
            for r in conn.execute(text("SELECT id, ST_AsBinary(geom) AS geom FROM comuna"))
        }
        units = conn.execute(text(
            "SELECT id, folio, comuna_id FROM productive_unit WHERE is_synthetic ORDER BY folio"
        )).all()
        values = []
        for u in units:
            p = random_point(comunas[u.comuna_id], random.Random(f"{SEED}:{u.folio}"))
            values.append({"id": u.id, "lon": round(p.x, 6), "lat": round(p.y, 6)})
        if values:
            conn.execute(text("""
                UPDATE productive_unit
                SET reference_point = ST_SetSRID(ST_MakePoint(:lon, :lat), 4326)
                WHERE id = :id AND is_synthetic
            """), values)
        outside = conn.execute(text("""
            SELECT count(*) FROM productive_unit pu JOIN comuna c ON c.id = pu.comuna_id
            WHERE pu.is_synthetic AND NOT ST_Contains(c.geom, pu.reference_point)
        """)).scalar_one()
    print(f"Comerciantes sintéticos ubicados: {len(values)}; fuera de su comuna: {outside}")
    return 1 if outside else 0


if __name__ == "__main__":
    sys.exit(main())
