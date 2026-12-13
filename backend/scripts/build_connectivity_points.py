"""Genera app/ai/data/connectivity_municipalities.json (insumo del modelo de puntos presenciales).

Cruza las menciones de municipios con problemas TIC de la encuesta del MinTIC a entidades
tras el terremoto (datos.gov.co v3tn-7h59) con los centroides DIVIPOLA del DANE
(datos.gov.co gdxc-w37w, lat/lon en EPSG:4326) y cuenta menciones por municipio.

Uso (desde backend/):
    .venv/bin/python -m scripts.build_connectivity_points            # usa los CSV de data/raw
    .venv/bin/python -m scripts.build_connectivity_points --refrescar  # vuelve a bajar DIVIPOLA

El JSON resultante se versiona: en Vercel el backend no descarga nada en caliente.
"""

from __future__ import annotations

import argparse
import csv
import json
import sys
import unicodedata
import urllib.request
from collections import Counter
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]
SURVEY_CSV = BACKEND_DIR / "data/raw/mintic/Resultados_encuesta_entidades_Terremoto_20261213.csv"
DIVIPOLA_CSV = BACKEND_DIR / "data/raw/divipola/divipola_municipios.csv"
DIVIPOLA_URL = "https://www.datos.gov.co/resource/gdxc-w37w.csv?$limit=5000"
OUTPUT_JSON = BACKEND_DIR / "app/ai/data/connectivity_municipalities.json"

COL_DEPARTMENT = "Seleccione el departamento."
COL_MUNICIPALITY = "Seleccione el municipio del departamento."

# Alias manuales (departamento normalizado, municipio normalizado) -> código DIVIPOLA.
# Hoy todas las filas casan por nombre; se dejan los casos conocidos por si la fuente cambia.
ALIASES: dict[tuple[str, str], str] = {
    ("VALLE DEL CAUCA", "CALI"): "76001",
    ("VALLE DEL CAUCA", "BUGA"): "76111",
    ("CHOCO", "BELEN DE BAJIRA"): "27493",
    ("BOGOTA D C", "BOGOTA"): "11001",
    ("BOGOTA", "BOGOTA"): "11001",
}

# Extensión plausible para el Eje Cafetero / Valle / Chocó (y Colombia continental en general).
LAT_RANGE = (-4.5, 13.5)
LON_RANGE = (-82.0, -66.0)


def normalize(text: str) -> str:
    """Mayúsculas, sin tildes, sin puntuación y con espacios simples."""
    text = unicodedata.normalize("NFKD", text.strip().upper())
    text = "".join(c for c in text if not unicodedata.combining(c))
    text = "".join(c if c.isalnum() else " " for c in text)
    return " ".join(text.split())


def parse_coord(value: str) -> float:
    return float(value.replace(",", "."))


def load_divipola(refresh: bool) -> dict[str, dict]:
    if refresh or not DIVIPOLA_CSV.exists():
        DIVIPOLA_CSV.parent.mkdir(parents=True, exist_ok=True)
        print(f"Descargando DIVIPOLA de {DIVIPOLA_URL}")
        with urllib.request.urlopen(DIVIPOLA_URL, timeout=60) as resp:  # noqa: S310
            DIVIPOLA_CSV.write_bytes(resp.read())
    rows: dict[str, dict] = {}
    with DIVIPOLA_CSV.open(encoding="utf-8-sig", newline="") as fh:
        for row in csv.DictReader(fh):
            code = row["cod_mpio"].strip().zfill(5)
            rows[code] = {
                "divipola_code": code,
                "department_code": row["cod_dpto"].strip().zfill(2),
                "department_name": row["dpto"].strip(),
                "municipality_name": row["nom_mpio"].strip(),
                "lat": parse_coord(row["latitud"]),
                "lon": parse_coord(row["longitud"]),
            }
    return rows


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--refrescar", action="store_true", help="vuelve a descargar DIVIPOLA")
    args = parser.parse_args()

    divipola = load_divipola(args.refrescar)
    by_name = {
        (normalize(r["department_name"]), normalize(r["municipality_name"])): code
        for code, r in divipola.items()
    }

    mentions: Counter[str] = Counter()
    survey_names: dict[str, tuple[str, str]] = {}
    unmatched: Counter[tuple[str, str]] = Counter()
    total = 0
    with SURVEY_CSV.open(encoding="utf-8-sig", newline="") as fh:
        for row in csv.DictReader(fh):
            total += 1
            dept, mun = row[COL_DEPARTMENT].strip(), row[COL_MUNICIPALITY].strip()
            key = (normalize(dept), normalize(mun))
            code = by_name.get(key) or ALIASES.get(key)
            if code is None:
                unmatched[(dept, mun)] += 1
                continue
            mentions[code] += 1
            survey_names.setdefault(code, (dept, mun))

    out = []
    for code in sorted(mentions):
        ref = divipola[code]
        dept, mun = survey_names[code]
        lat, lon = ref["lat"], ref["lon"]
        if not (LAT_RANGE[0] <= lat <= LAT_RANGE[1] and LON_RANGE[0] <= lon <= LON_RANGE[1]):
            print(f"AVISO: coordenadas fuera de Colombia para {code} {mun}: {lat}, {lon}")
        out.append(
            {
                "divipola_code": code,
                "department_name": dept,
                "municipality_name": mun,
                "lat": round(lat, 6),
                "lon": round(lon, 6),
                "mentions": mentions[code],
            }
        )

    OUTPUT_JSON.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT_JSON.write_text(json.dumps(out, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")

    depts = Counter()
    for r in out:
        depts[r["department_name"]] += r["mentions"]
    print(f"Filas leídas: {total} · casadas: {sum(mentions.values())} · sin casar: {sum(unmatched.values())}")
    for (dept, mun), n in unmatched.items():
        print(f"  SIN CASAR: {dept} / {mun} ({n})")
    print(f"Municipios: {len(out)} · departamentos: {dict(depts.most_common())}")
    print(f"Escrito {OUTPUT_JSON.relative_to(BACKEND_DIR)}")
    return 1 if unmatched else 0


if __name__ == "__main__":
    sys.exit(main())
