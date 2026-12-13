"""Polígonos reales de comunas y ubicación de comerciantes (BD real del .env: `make comunas-reales ubicar`).

Solo lectura.
"""

import pytest
from sqlalchemy import text

from app.db.session import SessionLocal

CITIES = ("66001", "17001", "76001")


def _scalar(sql: str):
    with SessionLocal() as db:
        return db.execute(text(sql)).scalar_one()


def test_comuna_geometries_valid_and_4326():
    assert _scalar("""
        SELECT count(*) FROM comuna
        WHERE NOT ST_IsValid(geom) OR ST_SRID(geom) <> 4326 OR ST_SRID(centroid) <> 4326
           OR GeometryType(geom) <> 'MULTIPOLYGON'
    """) == 0


def test_centroid_inside_its_polygon():
    assert _scalar("SELECT count(*) FROM comuna WHERE NOT ST_Contains(geom, centroid)") == 0


def test_synthetic_merchants_inside_their_comuna():
    assert _scalar("""
        SELECT count(*) FROM productive_unit pu JOIN comuna c ON c.id = pu.comuna_id
        WHERE pu.is_synthetic AND (pu.reference_point IS NULL OR NOT ST_Contains(c.geom, pu.reference_point))
    """) == 0


def test_most_comunas_have_real_polygons_with_plausible_area():
    with SessionLocal() as db:
        rows = db.execute(text("""
            SELECT municipality_code, count(*) FILTER (WHERE NOT is_synthetic) AS real,
                   coalesce(sum(ST_Area(geom::geography)) FILTER (WHERE NOT is_synthetic), 0) / 1e6 AS km2
            FROM comuna WHERE municipality_code = ANY(:codes) GROUP BY 1
        """), {"codes": list(CITIES)}).all()
    by_city = {r.municipality_code: r for r in rows}
    if all(r.real == 0 for r in rows):
        pytest.skip("Aún no se corrió `make comunas-reales`")
    # Cali ~120 km² urbanos; Pereira y Manizales ~35 km².
    assert by_city["76001"].real == 22 and 100 < by_city["76001"].km2 < 140
    assert by_city["17001"].real == 11 and 25 < by_city["17001"].km2 < 45
    assert by_city["66001"].real >= 18 and 25 < by_city["66001"].km2 < 45


def test_name_normalization():
    norm_name = pytest.importorskip("scripts.load_comunas_reales").norm_name
    assert norm_name("Comuna 01") == norm_name("Comuna 1") == norm_name("1") == "1"
    assert norm_name("Comuna Estación") == norm_name("La Estación") == "ESTACION"
    assert norm_name("Consota") == norm_name("Consotá")
    assert norm_name("Comuna san José") == norm_name("San José")
