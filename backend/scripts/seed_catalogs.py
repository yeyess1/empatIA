"""Semilla de catálogos geográficos (idempotente, upsert).

Municipios reales (DIVIPOLA) y comunas SINTÉTICAS: cada comuna es una celda de una grilla
alrededor del centro real de la ciudad (EPSG:4326), con is_synthetic=true (docs/modelo-datos.md D3).
Los polígonos no son los límites oficiales: `make comunas-reales` (scripts/load_comunas_reales.py) los
reemplaza por los oficiales y marca is_synthetic=false; este script ya no los pisa al re-ejecutarse.

Uso (desde backend/):  make seed   o   .venv/bin/python -m scripts.seed_catalogs
Se conecta con DATABASE_URL_DIRECT (session pooler), nunca con DATABASE_URL.
"""

import math

from sqlalchemy import create_engine, text
from sqlalchemy.pool import NullPool

from app.core.config import settings

# (divipola, nombre, cód. depto, depto, (lat, lon) del centro, tamaño de celda en grados, comunas)
CITIES = [
    (
        "66001", "Pereira", "66", "Risaralda", (4.8133, -75.6961), 0.012,
        [
            "Ferrocarril", "Olímpica", "San Joaquín", "Cuba", "Del Café", "El Oso", "Perla del Otún",
            "Consotá", "El Jardín", "Universidad", "Villavicencio", "Oriente", "Boston", "Centro",
            "Río Otún", "San Nicolás", "El Poblado", "Villa Santana", "Corales",
        ],
    ),
    (
        "17001", "Manizales", "17", "Caldas", (5.0689, -75.5174), 0.012,
        [
            "Atardeceres", "San José", "Cumanday", "La Estación", "Ciudadela del Norte",
            "Ecoturístico Cerro de Oro", "Tesorito", "Palogrande", "Universitaria", "La Fuente",
            "La Macarena",
        ],
    ),
    (
        "76001", "Cali", "76", "Valle del Cauca", (3.4372, -76.5225), 0.018,
        [f"Comuna {i}" for i in range(1, 23)],
    ),
]

UPSERT_MUNICIPALITY = text("""
    INSERT INTO municipality (divipola_code, name, department_code, department_name)
    VALUES (:code, :name, :dept_code, :dept_name)
    ON CONFLICT (divipola_code) DO UPDATE SET
        name = EXCLUDED.name,
        department_code = EXCLUDED.department_code,
        department_name = EXCLUDED.department_name
""")

UPSERT_COMUNA = text("""
    INSERT INTO comuna (municipality_code, code, name, centroid, geom, is_synthetic)
    VALUES (
        :municipality_code, :code, :name,
        ST_SetSRID(ST_MakePoint(:clon, :clat), 4326),
        ST_Multi(ST_MakeEnvelope(:xmin, :ymin, :xmax, :ymax, 4326)),
        true
    )
    ON CONFLICT (municipality_code, code) DO UPDATE SET
        name = EXCLUDED.name,
        -- No pisa los polígonos reales de scripts/load_comunas_reales.py (is_synthetic = false).
        centroid = CASE WHEN comuna.is_synthetic THEN EXCLUDED.centroid ELSE comuna.centroid END,
        geom = CASE WHEN comuna.is_synthetic THEN EXCLUDED.geom ELSE comuna.geom END
""")


def grid_cells(center: tuple[float, float], size: float, n: int):
    """n celdas cuadradas de `size` grados en una grilla centrada en `center` (lat, lon)."""
    cols = math.ceil(math.sqrt(n))
    rows = math.ceil(n / cols)
    lat0 = center[0] + rows * size / 2  # esquina noroeste
    lon0 = center[1] - cols * size / 2
    for i in range(n):
        r, c = divmod(i, cols)
        ymax = lat0 - r * size
        xmin = lon0 + c * size
        yield {"xmin": xmin, "ymin": ymax - size, "xmax": xmin + size, "ymax": ymax,
               "clon": xmin + size / 2, "clat": ymax - size / 2}


def main() -> None:
    engine = create_engine(settings.database_url_direct, poolclass=NullPool)
    with engine.begin() as conn:
        for code, name, dept_code, dept_name, center, size, comunas in CITIES:
            conn.execute(UPSERT_MUNICIPALITY,
                         {"code": code, "name": name, "dept_code": dept_code, "dept_name": dept_name})
            for i, (comuna, cell) in enumerate(zip(comunas, grid_cells(center, size, len(comunas))), 1):
                conn.execute(UPSERT_COMUNA,
                             {"municipality_code": code, "code": f"{i:02d}", "name": comuna, **cell})

        counts = conn.execute(text("""
            SELECT m.name, count(c.id)
            FROM municipality m LEFT JOIN comuna c ON c.municipality_code = m.divipola_code
            GROUP BY m.name ORDER BY m.name
        """)).all()
    for name, n in counts:
        print(f"{name}: {n} comunas")


if __name__ == "__main__":
    main()
