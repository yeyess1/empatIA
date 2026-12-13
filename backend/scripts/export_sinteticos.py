"""Exporta los datos SINTÉTICOS a CSV para revisión local (backend/data/export/, ignorado por git).

- comunas.csv: catálogo de comunas con centroide y geometría WKT (todas: el catálogo no tiene personas).
- comerciantes.csv: unidades productivas sintéticas con documento y nombre descifrados de la bóveda.
- entregas.csv: entregas sintéticas con documento descifrado.

Solo filas con is_synthetic = true. Los CSV contienen cédulas sintéticas completas: NO van a git ni se
comparten. UTF-8 con BOM y separador «;» (abre bien en Excel con configuración regional de Colombia).

Uso (desde backend/):  make export   o   .venv/bin/python -m scripts.export_sinteticos
Usa DATABASE_URL_DIRECT (session pooler) y ENCRYPTION_KEY para descifrar la bóveda.
"""

from __future__ import annotations

import csv
import sys
from pathlib import Path

from sqlalchemy import create_engine, text
from sqlalchemy.pool import NullPool

from app.core import crypto
from app.core.config import BACKEND_DIR, settings
from app.services.labels import (
    DELIVERY_STATUS_ENTITY_LABELS, FORMALITY_LABELS, LOSS_RANGE_LABELS, MODALITY_LABELS,
    SUPPORT_TYPE_LABELS, TRADE_LABELS, label,
)

EXPORT_DIR = BACKEND_DIR / "data" / "export"

COMUNAS_SQL = """
    SELECT c.id, m.name AS municipio, c.municipality_code, c.name, c.is_synthetic,
           round(ST_Y(c.centroid)::numeric, 6) AS lat, round(ST_X(c.centroid)::numeric, 6) AS lon,
           ST_AsText(c.geom) AS wkt
    FROM comuna c JOIN municipality m ON m.divipola_code = c.municipality_code
    ORDER BY c.municipality_code, c.code
"""

COMERCIANTES_SQL = """
    SELECT pu.folio, pu.person_key, v.ciphertext, v.nonce, v.key_version, p.doc_type,
           m.name AS municipio, c.name AS comuna, pu.formality, pu.trade, pu.trade_other, pu.modality,
           pu.estimated_loss_range,
           round(ST_Y(pu.reference_point)::numeric, 6) AS lat, round(ST_X(pu.reference_point)::numeric, 6) AS lon,
           EXISTS (SELECT 1 FROM delivery d WHERE d.person_key = pu.person_key
                   AND d.status <> 'cancelled') AS con_apoyo
    FROM productive_unit pu
    JOIN person p ON p.person_key = pu.person_key
    LEFT JOIN identity_vault.identity v ON v.person_key = pu.person_key
    JOIN municipality m ON m.divipola_code = pu.municipality_code
    JOIN comuna c ON c.id = pu.comuna_id
    WHERE pu.is_synthetic
    ORDER BY pu.folio
"""

ENTREGAS_SQL = """
    SELECT d.folio, d.person_key, v.ciphertext, v.nonce, v.key_version, p.doc_type,
           e.name AS entidad, pr.name AS programa, d.support_type, d.amount_cop, d.delivered_at,
           m.name AS municipio, c.name AS comuna, d.status, b.folio AS lote
    FROM delivery d
    JOIN person p ON p.person_key = d.person_key
    LEFT JOIN identity_vault.identity v ON v.person_key = d.person_key
    JOIN entity e ON e.id = d.entity_id
    JOIN program pr ON pr.id = d.program_id
    JOIN municipality m ON m.divipola_code = d.municipality_code
    JOIN comuna c ON c.id = d.comuna_id
    LEFT JOIN batch b ON b.id = d.batch_id
    WHERE d.is_synthetic
    ORDER BY d.folio
"""


def identity(row) -> dict:
    if row.ciphertext is None:
        return {}
    return crypto.decrypt_identity(row.ciphertext, row.nonce, row.person_key, row.key_version)


def write_csv(path: Path, header: list[str], rows: list[list]) -> None:
    with path.open("w", encoding="utf-8-sig", newline="") as fh:
        writer = csv.writer(fh, delimiter=";")
        writer.writerow(header)
        writer.writerows(rows)
    print(f"  {path.relative_to(BACKEND_DIR)}: {len(rows)} filas")


def main() -> int:
    EXPORT_DIR.mkdir(parents=True, exist_ok=True)
    engine = create_engine(settings.database_url_direct, poolclass=NullPool)
    with engine.connect() as conn:
        comunas = conn.execute(text(COMUNAS_SQL)).all()
        comerciantes = conn.execute(text(COMERCIANTES_SQL)).all()
        entregas = conn.execute(text(ENTREGAS_SQL)).all()

    print(f"Exportando a {EXPORT_DIR.relative_to(BACKEND_DIR)}/")
    write_csv(
        EXPORT_DIR / "comunas.csv",
        ["id", "municipio", "codigo_divipola", "nombre", "is_synthetic", "centroid_lat", "centroid_lon",
         "geom_wkt"],
        [[r.id, r.municipio, r.municipality_code, r.name, r.is_synthetic, r.lat, r.lon, r.wkt]
         for r in comunas],
    )

    rows = []
    for r in comerciantes:
        ident = identity(r)
        oficio = label(TRADE_LABELS, r.trade)
        if r.trade == "other" and r.trade_other:
            oficio = f"{oficio}: {r.trade_other}"
        rows.append([
            r.folio, ident.get("doc_type", r.doc_type), ident.get("doc_number", ""), ident.get("full_name", ""),
            r.municipio, r.comuna, label(FORMALITY_LABELS, r.formality), oficio,
            label(MODALITY_LABELS, r.modality) if r.modality else "",
            label(LOSS_RANGE_LABELS, r.estimated_loss_range), r.lat, r.lon,
            "Con apoyo" if r.con_apoyo else "Sin apoyo",
        ])
    write_csv(
        EXPORT_DIR / "comerciantes.csv",
        ["folio", "tipo_documento", "numero_documento", "nombre", "municipio", "comuna", "formalidad",
         "oficio", "modalidad", "rango_perdida", "lat", "lon", "registrado"],
        rows,
    )

    rows = []
    for r in entregas:
        ident = identity(r)
        rows.append([
            r.folio, ident.get("doc_type", r.doc_type), ident.get("doc_number", ""), r.entidad, r.programa,
            label(SUPPORT_TYPE_LABELS, r.support_type), r.amount_cop if r.amount_cop is not None else "",
            r.delivered_at.isoformat(), r.municipio, r.comuna,
            label(DELIVERY_STATUS_ENTITY_LABELS, r.status), r.lote or "",
        ])
    write_csv(
        EXPORT_DIR / "entregas.csv",
        ["folio", "tipo_documento", "numero_documento", "entidad", "programa", "tipo_apoyo", "monto_cop",
         "fecha_entrega", "municipio", "comuna", "estado", "lote"],
        rows,
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
