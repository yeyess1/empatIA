"""Polígonos REALES de las comunas urbanas de Pereira, Manizales y Cali (idempotente).

Reemplaza la geometría simulada que sembró scripts/seed_catalogs.py por los límites oficiales:
- Descarga (si no existen) los GeoJSON oficiales a backend/data/raw/<ciudad>/ (fuentes en FUENTES.md).
- Lee con GeoPandas, verifica el CRS y reproyecta a EPSG:4326, repara geometrías (make_valid),
  se queda solo con la parte poligonal, disuelve partes de la misma comuna y convierte a MultiPolygon.
- ACTUALIZA las filas existentes de `comuna` por (municipality_code, nombre normalizado): nunca borra ni
  crea filas, porque sus id los usan entregas, unidades productivas y programas. No renombra.
- centroid = ST_PointOnSurface(geom) y is_synthetic = false en las comunas con polígono real.
- municipality.geom = unión de sus comunas con polígono real.

Uso (desde backend/):  make comunas-reales   o   .venv/bin/python -m scripts.load_comunas_reales [--refrescar]
Usa DATABASE_URL_DIRECT (session pooler). Requiere geopandas (requirements-dev.txt).
"""

from __future__ import annotations

import argparse
import re
import sys
import unicodedata
import urllib.request
from dataclasses import dataclass
from pathlib import Path

import geopandas as gpd
from shapely import make_valid
from shapely.geometry import MultiPolygon, Polygon
from shapely.geometry.base import BaseGeometry
from sqlalchemy import create_engine, text
from sqlalchemy.pool import NullPool

from app.core.config import BACKEND_DIR, settings

RAW_DIR = BACKEND_DIR / "data" / "raw"


@dataclass(frozen=True)
class Source:
    municipality_code: str
    city: str
    url: str
    path: Path
    name_field: str
    original_crs: str


SOURCES = [
    Source(
        "66001", "Pereira",
        "https://services3.arcgis.com/Zdpg0E6lri7EggIc/arcgis/rest/services/Comunas_Acuerdo_No3/"
        "FeatureServer/0/query?where=1%3D1&outFields=*&outSR=4326&f=geojson",
        RAW_DIR / "pereira" / "comunas_pereira_acuerdo3_2026.geojson",
        "Comuna", "EPSG:3115 (MAGNA-SIRGAS / Colombia West zone)",
    ),
    Source(
        "17001", "Manizales",
        "https://sig.manizales.gov.co/wadmzl/rest/services/20_WEB/2021_consulta_catas_urbano_web/"
        "FeatureServer/0/query?where=1%3D1&outFields=*&outSR=4326&f=geojson",
        RAW_DIR / "manizales" / "comunas_manizales.geojson",
        "NOMBRES_CO", "CartManizalesMAGNA (Transverse Mercator local, sin código EPSG)",
    ),
    Source(
        "76001", "Cali",
        "https://ws-idesc.cali.gov.co/geoserver/dapm/ows?service=WFS&version=1.0.0&request=GetFeature"
        "&typeName=dapm:pdt_dpa_comunas&outputFormat=application/json&srsName=EPSG:4326",
        RAW_DIR / "cali" / "comunas_cali.geojson",
        "comnombre", "EPSG:6249 (MAGNA-SIRGAS / Cali urban grid)",
    ),
]

ARTICLES = ("LA ", "EL ", "LOS ", "LAS ")


def norm_name(name: str) -> str:
    """Clave de emparejamiento: sin tildes, mayúsculas, sin «Comuna», sin artículo inicial; «01» -> «1»."""
    value = unicodedata.normalize("NFKD", str(name or "")).encode("ascii", "ignore").decode()
    value = re.sub(r"[^A-Z0-9 ]", " ", value.upper())
    value = re.sub(r"\s+", " ", value).strip()
    value = re.sub(r"^COMUNA\s*", "", value)
    for art in ARTICLES:
        if value.startswith(art):
            value = value[len(art):]
    return str(int(value)) if value.isdigit() else value


def to_multipolygon(geom: BaseGeometry) -> MultiPolygon | None:
    """Repara y devuelve solo la parte poligonal como MultiPolygon (None si queda vacía)."""
    if geom is None or geom.is_empty:
        return None
    if not geom.is_valid:
        geom = make_valid(geom)
    polys: list[Polygon] = []
    stack = [geom]
    while stack:
        g = stack.pop()
        if isinstance(g, Polygon):
            if not g.is_empty and g.area > 0:
                polys.append(g)
        elif hasattr(g, "geoms"):
            stack.extend(g.geoms)
    return MultiPolygon(polys) if polys else None


def download(src: Source, refresh: bool) -> None:
    if src.path.exists() and not refresh:
        return
    src.path.parent.mkdir(parents=True, exist_ok=True)
    req = urllib.request.Request(src.url, headers={"User-Agent": "govtech-hackathon-loader/1.0"})
    with urllib.request.urlopen(req, timeout=120) as resp:
        src.path.write_bytes(resp.read())
    print(f"  descargado {src.path.relative_to(BACKEND_DIR)}")


def read_source(src: Source) -> tuple[gpd.GeoDataFrame, int]:
    """GeoDataFrame en EPSG:4326 con columnas key, source_name, geometry (una fila por comuna)."""
    gdf = gpd.read_file(src.path)
    if gdf.crs is None:
        print(f"  ADVERTENCIA {src.city}: archivo sin CRS; se asume EPSG:4326 (GeoJSON RFC 7946)")
        gdf = gdf.set_crs(4326)
    print(f"  {src.city}: {len(gdf)} features, CRS del archivo {gdf.crs.to_string()} "
          f"(original de la fuente: {src.original_crs})")
    if gdf.crs.to_epsg() != 4326:
        gdf = gdf.to_crs(4326)
    total = len(gdf)
    gdf["geometry"] = [to_multipolygon(g) for g in gdf.geometry]
    gdf = gdf[gdf.geometry.notna()].copy()
    dropped = total - len(gdf)
    gdf["key"] = gdf[src.name_field].map(norm_name)
    gdf["source_name"] = gdf[src.name_field].astype(str).str.strip()
    # Una comuna puede venir en varias features (p. ej. Ciudadela del Norte en Manizales): se disuelven.
    out = gdf.dissolve(by="key", aggfunc={"source_name": "first"}).reset_index()
    out["geometry"] = [to_multipolygon(g) for g in out.geometry]
    return out[["key", "source_name", "geometry"]], dropped


UPDATE_COMUNA = text("""
    UPDATE comuna SET
        geom = ST_Multi(ST_CollectionExtract(ST_MakeValid(ST_GeomFromText(:wkt, 4326)), 3)),
        is_synthetic = false
    WHERE id = :id
""")
UPDATE_CENTROID = text("""
    UPDATE comuna SET centroid = ST_PointOnSurface(geom)
    WHERE municipality_code = :code AND NOT is_synthetic
""")
UPDATE_MUNICIPALITY = text("""
    UPDATE municipality m SET geom = u.geom
    FROM (
        SELECT ST_Multi(ST_CollectionExtract(ST_MakeValid(ST_UnaryUnion(ST_Collect(geom))), 3)) AS geom
        FROM comuna WHERE municipality_code = :code AND NOT is_synthetic
    ) u
    WHERE m.divipola_code = :code AND u.geom IS NOT NULL
""")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--refrescar", action="store_true", help="Vuelve a descargar las fuentes")
    args = parser.parse_args()

    engine = create_engine(settings.database_url_direct, poolclass=NullPool)
    unmatched_rows: list[tuple[str, str, str]] = []
    name_diffs: list[tuple[str, str, str]] = []
    with engine.begin() as conn:
        for src in SOURCES:
            print(f"== {src.city}")
            download(src, args.refrescar)
            gdf, dropped = read_source(src)
            if dropped:
                print(f"  descartadas {dropped} features sin geometría poligonal válida")
            db_rows = conn.execute(
                text("SELECT id, name FROM comuna WHERE municipality_code = :c ORDER BY code"),
                {"c": src.municipality_code},
            ).all()
            db_by_key = {norm_name(r.name): r for r in db_rows}
            matched = 0
            for row in gdf.itertuples():
                db_row = db_by_key.pop(row.key, None)
                if db_row is None:
                    unmatched_rows.append((src.city, row.source_name, "fuente sin fila en BD (no se crea)"))
                    continue
                conn.execute(UPDATE_COMUNA, {"wkt": row.geometry.wkt, "id": db_row.id})
                matched += 1
                if row.source_name != db_row.name:
                    # Solo tildes, mayúsculas, prefijo «Comuna» o artículo: se conserva el nombre sembrado.
                    name_diffs.append((src.city, row.source_name, db_row.name))
            for db_row in db_by_key.values():
                unmatched_rows.append((src.city, db_row.name, "BD sin polígono oficial (queda simulada)"))
            conn.execute(UPDATE_CENTROID, {"code": src.municipality_code})
            conn.execute(UPDATE_MUNICIPALITY, {"code": src.municipality_code})
            print(f"  emparejadas {matched}/{len(db_rows)} comunas de la BD; {len(gdf)} polígonos en la fuente")

        summary = conn.execute(text("""
            SELECT m.name, count(*) FILTER (WHERE NOT c.is_synthetic) AS reales,
                   count(*) FILTER (WHERE c.is_synthetic) AS simuladas,
                   round((sum(ST_Area(c.geom::geography)) FILTER (WHERE NOT c.is_synthetic) / 1e6)::numeric, 1)
            FROM comuna c JOIN municipality m ON m.divipola_code = c.municipality_code
            GROUP BY m.name ORDER BY m.name
        """)).all()

    if name_diffs:
        print("\nEmparejadas con nombre distinto en la fuente (se conserva el de la BD):")
        for city, source_name, db_name in name_diffs:
            print(f"  {city:<10} | {source_name:<32} -> {db_name}")
    if unmatched_rows:
        print("\nSin emparejar:")
        print(f"  {'Ciudad':<10} | {'Nombre':<32} | Situación")
        for city, name, why in unmatched_rows:
            print(f"  {city:<10} | {name:<32} | {why}")
    print("\nResumen:")
    for name, real, sim, km2 in summary:
        print(f"  {name}: {real} reales, {sim} simuladas, área real {km2} km²")
    return 0


if __name__ == "__main__":
    sys.exit(main())
