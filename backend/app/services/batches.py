"""Carga masiva de entregas por CSV (Flujo 8, Vista 2.4): leer → relacionar columnas → validar → confirmar.

Funciones de servicio sin dependencias HTTP, para que también las use un script de semilla:

    parsed = parse_csv(content_bytes)
    batch = create_batch(db, user=user, entity=entity, program=program, content=content_bytes)
    confirm_batch(db, batch, decisions=[], user=user, is_synthetic=True)
    db.commit()

Reglas de privacidad: nunca se guarda la cédula en claro. `batch.rows_preview` lleva por fila el
person_key (HMAC), tipo de documento, últimos 4 dígitos, campos normalizados, estado y errores.
El archivo original no se guarda.
"""

from __future__ import annotations

import copy
import csv
import difflib
import io
import json
import random
import re
import unicodedata
import uuid
from collections.abc import Iterable, Mapping
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta, timezone
from typing import Any

from sqlalchemy import func, insert, select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.orm import Session

from app.core import crypto
from app.models import (
    Agreement, AppUser, AuditLog, Batch, Comuna, Delivery, DuplicateAlert, Entity, Municipality,
    Person, Program,
)
from app.models.entities import PRIVATE_KINDS
from app.services.duplicates import find_previous_deliveries

MAX_ROWS = 5000
MAX_BYTES = 4 * 1024 * 1024  # límite de cuerpo de Vercel (~4,5 MB)
EARTHQUAKE_DATE = date(2026, 8, 10)
COLOMBIA_TZ = timezone(timedelta(hours=-5))
FIRST_DATA_ROW = 2  # la fila 1 es el encabezado: la numeración coincide con Excel

# Columnas canónicas (nombre interno → etiqueta para el usuario).
CANONICAL_FIELDS: dict[str, str] = {
    "tipo_documento": "Tipo de documento",
    "numero_documento": "Número de documento",
    "fecha_expedicion": "Fecha de expedición",
    "tipo_apoyo": "Tipo de apoyo",
    "valor": "Valor (COP)",
    "fecha_entrega": "Fecha de entrega",
    "municipio": "Municipio",
    "zona": "Zona",
    "comuna": "Comuna",
    "barrio": "Barrio",
    "comprobante": "Comprobante",
    "programa": "Programa",
    "consent_medium": "Medio de la autorización",
    "consent_date": "Fecha de la autorización",
    "consent_support_code": "Código del soporte de autorización",
}
REQUIRED_FIELDS = ("numero_documento", "tipo_apoyo", "valor", "fecha_entrega", "municipio", "zona")
CONSENT_FIELDS = ("consent_medium", "consent_date", "consent_support_code")

# Sinónimos de encabezados (ya normalizados: minúsculas, sin tildes, separados por espacio).
HEADER_SYNONYMS: dict[str, tuple[str, ...]] = {
    "tipo_documento": ("tipo documento", "tipo de documento", "tipo doc", "tipo identificacion",
                       "tipo de identificacion", "td", "tipo id"),
    "numero_documento": ("numero documento", "numero de documento", "nro documento", "no documento",
                         "num documento", "n documento", "documento", "cedula", "cedula ciudadania",
                         "numero cedula", "nro cedula", "cc", "identificacion", "numero identificacion",
                         "nro identificacion", "no identificacion", "documento identidad", "doc"),
    "fecha_expedicion": ("fecha expedicion", "fecha de expedicion", "expedicion", "fecha exp",
                         "fecha expedicion documento"),
    "tipo_apoyo": ("tipo apoyo", "tipo de apoyo", "apoyo", "tipo ayuda", "tipo de ayuda", "ayuda",
                   "beneficio", "tipo beneficio", "tipo de beneficio"),
    "valor": ("valor", "monto", "valor cop", "monto cop", "valor entregado", "monto entregado",
              "valor apoyo", "cuantia", "valor pesos"),
    "fecha_entrega": ("fecha entrega", "fecha de entrega", "fecha", "fecha pago", "fecha de pago",
                      "fecha desembolso"),
    "municipio": ("municipio", "ciudad", "divipola", "cod municipio", "codigo municipio",
                  "codigo divipola", "municipio divipola"),
    "zona": ("zona", "area", "zona urbana rural", "urbana rural", "clase zona"),
    "comuna": ("comuna", "comuna corregimiento", "localidad", "comuna o corregimiento"),
    "barrio": ("barrio", "vereda", "barrio vereda", "barrio o vereda", "sector"),
    "comprobante": ("comprobante", "numero comprobante", "nro comprobante", "soporte", "recibo",
                    "codigo comprobante", "soporte entrega"),
    "programa": ("programa", "nombre programa", "nombre del programa"),
    "consent_medium": ("consent medium", "medio autorizacion", "medio de autorizacion",
                       "medio consentimiento"),
    "consent_date": ("consent date", "fecha autorizacion", "fecha de autorizacion",
                     "fecha consentimiento"),
    "consent_support_code": ("consent support code", "codigo soporte autorizacion",
                             "soporte autorizacion", "codigo autorizacion", "codigo consentimiento"),
}

SUPPORT_TYPE_LABELS = {
    "transfer": "Transferencia",
    "working_capital": "Capital de trabajo",
    "rent": "Arriendo",
    "repair": "Reparación",
    "credit": "Crédito",
    "humanitarian_kit": "Kit humanitario",
    "tax_relief": "Alivio tributario",
}
_SUPPORT_ALIASES = {
    "transferencia": "transfer", "transferencia monetaria": "transfer", "transfer": "transfer",
    "capital de trabajo": "working_capital", "capital trabajo": "working_capital",
    "working capital": "working_capital",
    "arriendo": "rent", "auxilio de arriendo": "rent", "arrendamiento": "rent", "rent": "rent",
    "reparacion": "repair", "reparacion de local": "repair", "repair": "repair",
    "credito": "credit", "credit": "credit",
    "kit humanitario": "humanitarian_kit", "kit": "humanitarian_kit", "humanitarian kit": "humanitarian_kit",
    "alivio tributario": "tax_relief", "tax relief": "tax_relief",
}
_DOC_TYPE_ALIASES = {
    "cc": "CC", "c c": "CC", "cedula": "CC", "cedula de ciudadania": "CC", "cedula ciudadania": "CC",
    "ce": "CE", "c e": "CE", "cedula de extranjeria": "CE", "cedula extranjeria": "CE",
    "ppt": "PPT", "permiso por proteccion temporal": "PPT",
    "pep": "PEP", "permiso especial de permanencia": "PEP",
}
_ZONE_ALIASES = {
    "urbana": "urban", "urbano": "urban", "u": "urban", "urban": "urban", "cabecera": "urban",
    "cabecera municipal": "urban",
    "rural": "rural", "r": "rural", "centro poblado": "rural", "rural disperso": "rural",
}
_MUNICIPALITY_ALIASES = {"santiago de cali": "cali"}
_DATE_FORMATS = ("%Y-%m-%d", "%d/%m/%Y", "%d-%m-%Y", "%Y/%m/%d", "%d.%m.%Y")


class BatchError(Exception):
    """Error de negocio con código HTTP sugerido y mensaje en español."""

    def __init__(self, status_code: int, message: str):
        super().__init__(message)
        self.status_code = status_code
        self.message = message


@dataclass
class ParsedCSV:
    headers: list[str]
    rows: list[tuple[int, dict[str, str]]]  # (número de fila como en Excel, encabezado → valor)
    encoding: str
    delimiter: str


@dataclass
class RowDecision:
    row: int
    action: str  # "exclude" | "register"
    justification: str | None = None


@dataclass
class ValidationResult:
    rows: list[dict[str, Any]] = field(default_factory=list)

    def count(self, status: str) -> int:
        return sum(1 for r in self.rows if r["status"] == status)


# --- Utilidades ------------------------------------------------------------------------------


def normalize_text(value: str | None) -> str:
    """Minúsculas, sin tildes y con un solo espacio entre palabras («Nro. Documento» → «nro documento»)."""
    text = unicodedata.normalize("NFKD", str(value or ""))
    text = "".join(c for c in text if not unicodedata.combining(c)).lower()
    return " ".join(re.sub(r"[^0-9a-z]+", " ", text).split())


def today_colombia() -> date:
    return datetime.now(COLOMBIA_TZ).date()


def parse_date(value: str) -> date | None:
    raw = (value or "").strip().split(" ")[0].split("T")[0]
    for fmt in _DATE_FORMATS:
        try:
            return datetime.strptime(raw, fmt).date()
        except ValueError:
            continue
    return None


def parse_amount(value: str) -> int | None:
    """COP entero. Acepta «1.000.000», «$ 1.000.000», «1000000», «1,000,000» y «1.000.000,00»."""
    raw = re.sub(r"[\s$]|COP", "", (value or "").strip(), flags=re.IGNORECASE)
    raw = re.sub(r"[.,]00?$", "", raw)
    if re.fullmatch(r"\d{1,3}([.,]\d{3})+", raw):
        raw = re.sub(r"[.,]", "", raw)
    return int(raw) if re.fullmatch(r"\d+", raw) else None


def support_type_label(code: str | None) -> str:
    return SUPPORT_TYPE_LABELS.get(code or "", code or "")


def _safe_last4(raw: str) -> str | None:
    clean = re.sub(r"[^0-9A-Za-z]", "", raw or "")
    return clean[-4:].rjust(4, "0").upper() if clean else None


def masked_document(row: Mapping[str, Any]) -> str:
    if row.get("last4"):
        return crypto.mask(row.get("doc_type") or "CC", row["last4"])
    return "Sin documento"


# --- 1. Leer el CSV --------------------------------------------------------------------------


def parse_csv(content: bytes) -> ParsedCSV:
    """Lee el CSV con la stdlib. Detecta separador (; o ,) y codificación (utf-8, utf-8-sig, latin-1).

    Todos los valores quedan como texto (no se pierden ceros iniciales). Omite filas vacías.
    """
    if not content or not content.strip():
        raise BatchError(422, "El archivo está vacío.")
    if len(content) > MAX_BYTES:
        raise BatchError(413, "El archivo supera el tamaño máximo de 4 MB. Divídalo en varios lotes.")
    if content[:4] == b"PK\x03\x04" or content[:8] == b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1":
        raise BatchError(422, "Por ahora solo se aceptan archivos .csv. En Excel use «Guardar como» → CSV.")

    if content.startswith(b"\xef\xbb\xbf"):
        encoding, text = "utf-8-sig", content.decode("utf-8-sig")
    else:
        try:
            encoding, text = "utf-8", content.decode("utf-8")
        except UnicodeDecodeError:
            encoding, text = "latin-1", content.decode("latin-1")

    first_line = next((line for line in text.splitlines() if line.strip()), "")
    delimiter = ";" if first_line.count(";") >= first_line.count(",") and ";" in first_line else ","

    reader = csv.reader(io.StringIO(text, newline=""), delimiter=delimiter)
    headers: list[str] | None = None
    rows: list[tuple[int, dict[str, str]]] = []
    for line_no, values in enumerate(reader, start=1):
        if not any(v.strip() for v in values):
            continue
        if headers is None:
            headers = [h.strip() for h in values]
            if len(set(h for h in headers if h)) != len([h for h in headers if h]):
                raise BatchError(422, "El archivo tiene columnas con el mismo nombre. Renómbrelas.")
            continue
        rows.append((line_no, {h: (values[i].strip() if i < len(values) else "")
                               for i, h in enumerate(headers) if h}))
        if len(rows) > MAX_ROWS:
            raise BatchError(422, f"El archivo supera el máximo de {MAX_ROWS:,} filas.".replace(",", "."))
    if not headers:
        raise BatchError(422, "El archivo no tiene encabezados.")
    if not rows:
        raise BatchError(422, "El archivo no tiene filas con datos.")
    return ParsedCSV(headers=[h for h in headers if h], rows=rows, encoding=encoding, delimiter=delimiter)


# --- 2. Relacionar columnas ------------------------------------------------------------------


def suggest_mapping(headers: Iterable[str]) -> dict[str, str | None]:
    """Sugiere {columna canónica: encabezado del archivo} por similitud de nombres.

    Primero coincidencias exactas con sinónimos (p. ej. «CEDULA», «Nro documento» → numero_documento);
    luego similitud difusa (≥ 0,8). Cada encabezado se usa una sola vez.
    """
    headers = list(headers)
    normalized = {h: normalize_text(h) for h in headers}
    candidates: list[tuple[float, int, str, str]] = []  # (puntaje, prioridad, campo, encabezado)
    for priority, (canonical, synonyms) in enumerate(HEADER_SYNONYMS.items()):
        options = {normalize_text(canonical), *synonyms}
        for header, norm in normalized.items():
            if not norm:
                continue
            if norm in options:
                score = 1.0
            else:
                score = max(difflib.SequenceMatcher(None, norm, opt).ratio() for opt in options)
            if score >= 0.8:
                candidates.append((score, -priority, canonical, header))

    mapping: dict[str, str | None] = {f: None for f in CANONICAL_FIELDS}
    used: set[str] = set()
    for score, _, canonical, header in sorted(candidates, reverse=True):
        if mapping[canonical] is None and header not in used:
            mapping[canonical] = header
            used.add(header)
    return mapping


def resolve_mapping(
    headers: list[str], client_mapping: Mapping[str, str | None] | None, *, require_consent: bool
) -> tuple[dict[str, str | None], dict[str, str | None]]:
    """Devuelve (mapeo usado, mapeo sugerido). El del cliente manda sobre la sugerencia."""
    suggested = suggest_mapping(headers)
    used = dict(suggested)
    if client_mapping:
        unknown = set(client_mapping) - set(CANONICAL_FIELDS)
        if unknown:
            raise BatchError(422, f"Columnas canónicas desconocidas en el mapeo: {', '.join(sorted(unknown))}.")
        for canonical, header in client_mapping.items():
            if header and header not in headers:
                raise BatchError(422, f"La columna «{header}» no existe en el archivo.")
            used[canonical] = header or None
    required = list(REQUIRED_FIELDS) + (list(CONSENT_FIELDS) if require_consent else [])
    missing = [CANONICAL_FIELDS[f] for f in required if not used.get(f)]
    if missing:
        raise BatchError(
            422,
            f"No encontramos en el archivo las columnas: {', '.join(missing)}. "
            f"Columnas del archivo: {', '.join(headers)}. Relaciónelas en el mapeo de columnas.",
        )
    return used, suggested


# --- 3. Validar filas ------------------------------------------------------------------------


def _legal_basis(entity: Entity) -> str:
    if entity.kind == "public":
        return "public"
    if entity.kind in PRIVATE_KINDS and entity.legal_route in ("A", "B"):
        return entity.legal_route
    raise BatchError(403, "Su entidad no está habilitada para registrar entregas.")


class _Catalogs:
    """Catálogos que se cargan una vez por lote (no se guardan entre peticiones)."""

    def __init__(self, db: Session, entity: Entity):
        self.municipalities = {m.divipola_code: m for m in db.scalars(select(Municipality))}
        self.municipality_by_name = {normalize_text(m.name): code for code, m in self.municipalities.items()}
        self.comunas: dict[str, list[Comuna]] = {}
        for c in db.scalars(select(Comuna).order_by(Comuna.municipality_code, Comuna.code)):
            self.comunas.setdefault(c.municipality_code, []).append(c)
        self.programs = list(db.scalars(select(Program).where(Program.entity_id == entity.id)))
        self.agreements = list(db.scalars(
            select(Agreement).where(Agreement.private_entity_id == entity.id, Agreement.status == "active")
        ))

    def municipality(self, value: str) -> str | None:
        raw = value.strip()
        if re.fullmatch(r"\d{4,5}", raw):
            code = raw.zfill(5)  # Excel suele quitar el 0 inicial (05001 → 5001)
            return code if code in self.municipalities else None
        name = normalize_text(re.split(r"[-(,]", raw)[0])
        name = _MUNICIPALITY_ALIASES.get(name, name)
        return self.municipality_by_name.get(name)

    def comuna(self, municipality_code: str, value: str, seed: str) -> Comuna | None:
        options = self.comunas.get(municipality_code, [])
        norm = normalize_text(value)
        if norm:
            for c in options:
                if norm in (normalize_text(c.name), normalize_text(c.code), normalize_text(f"comuna {c.code}")):
                    return c
        # Sin comuna o no existe en el municipio: comuna aleatoria (decisión del arquitecto), estable por persona.
        return random.Random(seed).choice(options) if options else None

    def program(self, value: str) -> Program | None:
        norm = normalize_text(value)
        for p in self.programs:
            if value.strip() == str(p.id) or norm == normalize_text(p.name):
                return p
        return None

    def agreement(self, municipality_code: str, support_type: str, on: date) -> Agreement | None:
        for a in self.agreements:
            if (municipality_code in (a.scope_municipalities or [])
                    and support_type in (a.scope_support_types or [])
                    and a.valid_from <= on <= a.valid_to):
                return a
        return None


def _validate_document(doc_type_raw: str, number_raw: str, row: dict[str, Any]) -> list[str]:
    errors: list[str] = []
    doc_type = _DOC_TYPE_ALIASES.get(normalize_text(doc_type_raw)) if doc_type_raw.strip() else "CC"
    if doc_type is None:
        errors.append(f"Tipo de documento «{doc_type_raw}» no válido. Use CC, CE, PPT o PEP.")
        doc_type = "CC"
    row["doc_type"] = doc_type
    row["last4"] = _safe_last4(number_raw)
    raw = number_raw.strip()
    if not raw:
        return errors + ["Falta el número de documento."]
    if re.search(r"\d[eE][+-]?\d", raw):
        return errors + ["El documento está en notación científica (p. ej. 1,08E+09). "
                         "Guarde la columna como texto en Excel."]
    if doc_type == "CC":
        if not re.fullmatch(r"[\d.\s-]+", raw):
            return errors + ["La cédula solo debe tener números."]
        digits = re.sub(r"\D", "", raw)
        if not 5 <= len(digits) <= 10:
            return errors + ["La cédula debe tener entre 5 y 10 dígitos."]
    else:
        clean = re.sub(r"[^0-9A-Za-z]", "", raw)
        if not 4 <= len(clean) <= 15:
            return errors + [f"El documento {doc_type} debe tener entre 4 y 15 letras o números."]
    if errors:
        return errors
    row["person_key"] = crypto.person_key(doc_type, raw)
    row["last4"] = crypto.last4(crypto.normalize_doc(doc_type, raw))
    return errors


def validate_rows(
    db: Session,
    entity: Entity,
    program: Program | None,
    rows: list[tuple[int, dict[str, str]]],
    mapping: Mapping[str, str | None],
) -> ValidationResult:
    """Valida cada fila y marca duplicados (contra la BD y dentro del mismo archivo).

    `rows` viene de `parse_csv(...).rows`; `mapping` es {columna canónica: encabezado del archivo}.
    `program` es el programa por defecto (la columna «programa» puede cambiarlo por fila).
    No escribe en la BD.
    """
    legal_basis = _legal_basis(entity)
    cat = _Catalogs(db, entity)
    today = today_colombia()

    def get(values: dict[str, str], canonical: str) -> str:
        header = mapping.get(canonical)
        return (values.get(header) or "").strip() if header else ""

    result = ValidationResult()
    for row_no, values in rows:
        row: dict[str, Any] = {"row": row_no, "status": "ok", "errors": [], "legal_basis": legal_basis}
        errors: list[str] = row["errors"]
        errors += _validate_document(get(values, "tipo_documento"), get(values, "numero_documento"), row)

        issue_raw = get(values, "fecha_expedicion")
        if issue_raw:
            issue = parse_date(issue_raw)
            if issue is None or not date(1900, 1, 1) <= issue <= today:
                errors.append(f"Fecha de expedición «{issue_raw}» no válida. Use DD/MM/AAAA.")
            elif row.get("person_key"):
                row["issue_date_hmac"] = crypto.issue_date_hmac(row["person_key"], issue)

        support_raw = get(values, "tipo_apoyo")
        support_type = _SUPPORT_ALIASES.get(normalize_text(support_raw))
        if support_type is None:
            errors.append(f"Tipo de apoyo «{support_raw}» no válido. Use: "
                          f"{', '.join(v.lower() for v in SUPPORT_TYPE_LABELS.values())}.")
        row["support_type"] = support_type

        amount_raw = get(values, "valor")
        amount = parse_amount(amount_raw)
        if amount is None:
            errors.append(f"Valor «{amount_raw}» no válido. Escriba pesos sin decimales, p. ej. 1.000.000.")
        elif amount <= 0:
            errors.append("El valor debe ser mayor que cero.")
        row["amount_cop"] = amount

        delivered_raw = get(values, "fecha_entrega")
        delivered = parse_date(delivered_raw)
        if delivered is None:
            errors.append(f"Fecha de entrega «{delivered_raw}» no válida. Use DD/MM/AAAA.")
        elif not EARTHQUAKE_DATE <= delivered <= today:
            errors.append(f"La fecha de entrega debe estar entre el 10/08/2026 (sismo) y hoy "
                          f"({today.strftime('%d/%m/%Y')}).")
        row["delivered_at"] = delivered.isoformat() if delivered else None

        muni_raw = get(values, "municipio")
        muni = cat.municipality(muni_raw) if muni_raw else None
        if muni is None:
            errors.append(f"Municipio «{muni_raw}» no existe en DIVIPOLA o no está habilitado."
                          if muni_raw else "Falta el municipio.")
        row["municipality_code"] = muni

        zone_raw = get(values, "zona")
        zone = _ZONE_ALIASES.get(normalize_text(zone_raw))
        if zone is None:
            errors.append(f"Zona «{zone_raw}» no válida. Use urbana o rural." if zone_raw else "Falta la zona.")
        row["zone"] = zone

        if muni:
            comuna = cat.comuna(muni, get(values, "comuna"), f"{row.get('person_key') or row_no}:{muni}")
            if comuna is None:
                errors.append("El municipio no tiene comunas cargadas.")
            else:
                row["comuna_id"], row["comuna_name"] = str(comuna.id), comuna.name
        row["neighborhood"] = get(values, "barrio") or None
        row["receipt_code"] = get(values, "comprobante") or None

        program_raw = get(values, "programa")
        row_program = cat.program(program_raw) if program_raw else program
        if row_program is None:
            errors.append(f"El programa «{program_raw}» no existe en su entidad." if program_raw
                          else "Falta el programa: elíjalo al cargar el archivo o agregue la columna.")
        else:
            row["program_id"] = str(row_program.id)
            if support_type and row_program.support_types and support_type not in row_program.support_types:
                errors.append(f"El programa «{row_program.name}» no entrega {support_type_label(support_type).lower()}.")
            if muni and row_program.municipalities and muni not in row_program.municipalities:
                errors.append(f"El programa «{row_program.name}» no cubre el municipio "
                              f"{cat.municipalities[muni].name}.")

        if legal_basis == "A" and muni and support_type and delivered:
            agreement = cat.agreement(muni, support_type, delivered)
            if agreement is None:
                errors.append("No hay un convenio activo que cubra este municipio, este tipo de apoyo "
                              "y esta fecha de entrega.")
            else:
                row["agreement_id"] = str(agreement.id)
        if legal_basis == "B":
            medium, code = get(values, "consent_medium"), get(values, "consent_support_code")
            consent_raw = get(values, "consent_date")
            consent = parse_date(consent_raw) if consent_raw else None
            if not medium:
                errors.append("Falta el medio de la autorización (Ruta B).")
            if not code:
                errors.append("Falta el código del soporte de autorización (Ruta B).")
            if consent is None:
                errors.append("Falta la fecha de la autorización o no es válida (Ruta B).")
            elif consent > today or (delivered and consent > delivered):
                errors.append("La autorización debe ser anterior o igual a la fecha de entrega.")
            row.update(consent_medium=medium or None, consent_support_code=code or None,
                       consent_date=consent.isoformat() if consent else None)

        if errors:
            row["status"] = "error"
        result.rows.append(row)

    # Duplicados: contra la BD (misma regla que find_previous_delivery) y dentro del archivo.
    valid = [r for r in result.rows if r["status"] == "ok"]
    previous = find_previous_deliveries(db, {(r["person_key"], r["support_type"]) for r in valid})
    first_seen: dict[tuple[str, str], int] = {}
    for r in valid:
        pair = (r["person_key"], r["support_type"])
        label = support_type_label(r["support_type"]).lower()
        if pair in previous:
            prev = previous[pair]
            same_entity = prev.entity_id == entity.id
            r["status"] = "duplicate"
            r["duplicate"] = {
                "source": "db",
                "previous_delivery_id": str(prev.id),
                "previous_folio": prev.folio if same_entity else None,
                "first_row": None,
                "reason": (f"Ya recibió {label} de su entidad (entrega {prev.folio} del "
                           f"{prev.delivered_at.strftime('%d/%m/%Y')})." if same_entity
                           else "Esta persona ya recibió este tipo de apoyo."),
            }
        elif pair in first_seen:
            r["status"] = "duplicate"
            r["duplicate"] = {
                "source": "file", "previous_delivery_id": None, "previous_folio": None,
                "first_row": first_seen[pair],
                "reason": f"Repite la persona y el tipo de apoyo de la fila {first_seen[pair]} de este archivo.",
            }
        else:
            first_seen[pair] = r["row"]
    return result


# --- 4. Crear el lote (vista previa) ---------------------------------------------------------


def get_batch(db: Session, batch_id: uuid.UUID, entity_id: uuid.UUID | None, *, for_update: bool = False) -> Batch:
    """Lote de la entidad o BatchError 404 (no revela si existe para otra entidad)."""
    stmt = select(Batch).where(Batch.id == batch_id, Batch.entity_id == entity_id)
    if for_update:
        stmt = stmt.with_for_update()
    batch = db.scalars(stmt).first() if entity_id else None
    if batch is None:
        raise BatchError(404, "No encontramos ese lote en su entidad.")
    return batch


def create_batch(
    db: Session,
    *,
    user: AppUser,
    entity: Entity,
    content: bytes,
    program: Program | None = None,
    column_mapping: Mapping[str, str | None] | None = None,
    idempotency_key: str | None = None,
    source: str = "csv",
) -> tuple[Batch, bool]:
    """Lee, relaciona y valida el archivo y guarda el lote en estado `previewed` (hace flush, no commit).

    Devuelve (lote, creado). Si la Idempotency-Key ya existe para la entidad, devuelve ese lote y False.
    """
    if idempotency_key:
        existing = db.scalars(select(Batch).where(Batch.idempotency_key == idempotency_key)).first()
        if existing is not None:
            if existing.entity_id != entity.id:
                raise BatchError(409, "Esa clave de idempotencia ya fue usada. Genere una nueva.")
            return existing, False
    if program is not None and program.entity_id != entity.id:
        raise BatchError(404, "No encontramos ese programa en su entidad.")

    legal_basis = _legal_basis(entity)
    parsed = parse_csv(content)
    used, suggested = resolve_mapping(parsed.headers, column_mapping, require_consent=legal_basis == "B")
    result = validate_rows(db, entity, program, parsed.rows, used)

    error_report = [
        {"row": r["row"], "document_masked": masked_document(r), "messages": r["errors"]}
        for r in result.rows if r["status"] == "error"
    ]
    batch = Batch(
        entity_id=entity.id,
        program_id=program.id if program else None,
        uploaded_by=user.id,
        source=source,
        status="previewed",
        total_rows=len(result.rows),
        ok_rows=result.count("ok"),
        error_rows=result.count("error"),
        duplicate_rows=result.count("duplicate"),
        column_mapping={
            "used": used, "suggested": suggested, "headers": parsed.headers,
            "encoding": parsed.encoding, "delimiter": parsed.delimiter,
        },
        rows_preview=result.rows,
        error_report=error_report,
        idempotency_key=idempotency_key,
    )
    db.add(batch)
    db.flush()
    db.refresh(batch)
    return batch, True


# --- 5. Confirmar ----------------------------------------------------------------------------


def _check_decisions(rows: list[dict[str, Any]], decisions: Iterable[RowDecision]) -> dict[int, RowDecision]:
    duplicate_rows = {r["row"] for r in rows if r["status"] == "duplicate"}
    by_row: dict[int, RowDecision] = {}
    for d in decisions:
        if d.row in by_row:
            raise BatchError(422, f"La fila {d.row} tiene más de una decisión.")
        if d.row not in duplicate_rows:
            raise BatchError(422, f"La fila {d.row} no es un posible duplicado.")
        if d.action not in ("exclude", "register"):
            raise BatchError(422, f"Decisión no válida para la fila {d.row}: use excluir o registrar.")
        if d.action == "register" and not (d.justification or "").strip():
            raise BatchError(422, f"La fila {d.row} necesita una justificación para registrarse de todas formas.")
        by_row[d.row] = d
    return by_row


def confirm_batch(
    db: Session,
    batch: Batch,
    decisions: Iterable[RowDecision],
    user: AppUser,
    *,
    is_synthetic: bool = False,
) -> Batch:
    """Registra el lote en una sola transacción (hace flush; quien llama hace commit).

    - Filas ok → entrega. Duplicados sin decisión → se excluyen.
    - Cada duplicado crea su duplicate_alert (cancelled si se excluye; registered_justified si se registra).
    - Idempotente: si el lote ya está confirmado lo devuelve tal cual, sin crear nada.
    """
    if batch.status == "confirmed":
        return batch
    if batch.status != "previewed":
        raise BatchError(409, "Este lote no se puede confirmar en su estado actual.")

    rows: list[dict[str, Any]] = copy.deepcopy(batch.rows_preview or [])
    by_row = _check_decisions(rows, decisions)
    now = datetime.now(timezone.utc)

    # Personas (seudonimizadas): se crean si no existen; no se pisa la fecha de expedición ya guardada.
    people: dict[str, dict[str, Any]] = {}
    for r in rows:
        if r["status"] != "error" and r["person_key"] not in people:
            people[r["person_key"]] = {
                "person_key": r["person_key"], "doc_type": r["doc_type"], "doc_last4": r["last4"],
                "issue_date_hmac": r.get("issue_date_hmac"), "municipality_code": r["municipality_code"],
                "is_registered": False, "is_synthetic": is_synthetic,
            }
    if people:
        # coalesce(person.x, excluded.x): completa datos faltantes sin pisar los ya registrados.
        stmt = pg_insert(Person).values(list(people.values()))
        stmt = stmt.on_conflict_do_update(
            index_elements=[Person.person_key],
            set_={
                "issue_date_hmac": func.coalesce(Person.issue_date_hmac, stmt.excluded.issue_date_hmac),
                "municipality_code": func.coalesce(Person.municipality_code, stmt.excluded.municipality_code),
            },
        )
        db.execute(stmt)

    deliveries: list[dict[str, Any]] = []
    alerts: list[dict[str, Any]] = []
    created: dict[tuple[str, str], uuid.UUID] = {}
    for r in rows:
        if r["status"] == "error":
            continue
        pair = (r["person_key"], r["support_type"])
        decision = by_row.get(r["row"]) if r["status"] == "duplicate" else None
        register = r["status"] == "ok" or (decision is not None and decision.action == "register")
        delivery_id = None
        if register:
            delivery_id = uuid.uuid4()
            deliveries.append({
                "id": delivery_id, "person_key": r["person_key"], "beneficiary_kind": "natural_person",
                "entity_id": batch.entity_id, "program_id": uuid.UUID(r["program_id"]),
                "agreement_id": uuid.UUID(r["agreement_id"]) if r.get("agreement_id") else None,
                "support_type": r["support_type"], "amount_cop": r["amount_cop"],
                "delivered_at": date.fromisoformat(r["delivered_at"]),
                "municipality_code": r["municipality_code"], "zone": r["zone"],
                "comuna_id": uuid.UUID(r["comuna_id"]), "neighborhood": r.get("neighborhood"),
                "legal_basis": r["legal_basis"], "receipt_code": r.get("receipt_code"),
                "consent_medium": r.get("consent_medium"),
                "consent_date": date.fromisoformat(r["consent_date"]) if r.get("consent_date") else None,
                "consent_support_code": r.get("consent_support_code"),
                "batch_id": batch.id, "status": "active", "registered_by_user_id": user.id,
                "is_synthetic": is_synthetic,
            })
            r["delivery_id"] = str(delivery_id)
            created.setdefault(pair, delivery_id)
        if r["status"] == "duplicate":
            dup = r["duplicate"]
            previous_id = (uuid.UUID(dup["previous_delivery_id"]) if dup.get("previous_delivery_id")
                           else created.get(pair))
            r["decision"] = "register" if register else "exclude"
            r["justification"] = decision.justification.strip() if register and decision else None
            if previous_id is not None:
                alerts.append({
                    "person_key": r["person_key"], "entity_id": batch.entity_id,
                    "support_type": r["support_type"], "previous_delivery_id": previous_id,
                    "attempted_delivery_id": delivery_id, "batch_id": batch.id,
                    "decision": "registered_justified" if register else "cancelled",
                    "justification": r["justification"], "decided_by": user.id, "decided_at": now,
                })

    if deliveries:
        db.execute(insert(Delivery), deliveries)
    if alerts:
        db.execute(insert(DuplicateAlert), alerts)

    batch.rows_preview = rows
    batch.status = "confirmed"
    batch.confirmed_at = now
    summary = confirmation_summary(batch)
    db.add(AuditLog(user_id=user.id, action="confirm_batch", table_name="batch", record_id=batch.folio,
                    after=summary))
    db.flush()
    return batch


# --- Lectura ---------------------------------------------------------------------------------


def confirmation_summary(batch: Batch) -> dict[str, int] | None:
    if batch.status != "confirmed":
        return None
    rows = batch.rows_preview or []
    return {
        "deliveries_created": sum(1 for r in rows if r.get("delivery_id")),
        "duplicates_registered": sum(1 for r in rows if r.get("decision") == "register"),
        "duplicates_excluded": sum(1 for r in rows if r.get("decision") == "exclude"),
    }


def batch_summary(batch: Batch) -> dict[str, Any]:
    """Resumen del lote para la API (sin person_key ni cédulas)."""
    mapping = batch.column_mapping or {}
    rows = batch.rows_preview or []
    used = mapping.get("used") or {}
    return {
        "id": batch.id,
        "folio": batch.folio,
        "status": batch.status,
        "source": batch.source,
        "program_id": batch.program_id,
        "created_at": batch.created_at,
        "confirmed_at": batch.confirmed_at,
        "totals": {"total": batch.total_rows, "ok": batch.ok_rows, "error": batch.error_rows,
                   "duplicate": batch.duplicate_rows},
        "file": {"encoding": mapping.get("encoding"), "delimiter": mapping.get("delimiter"),
                 "headers": mapping.get("headers") or []},
        "column_mapping": used,
        "suggested_mapping": mapping.get("suggested") or {},
        "unmapped_headers": [h for h in mapping.get("headers") or [] if h not in set(used.values())],
        "error_rows": [
            {"row": r["row"], "document_masked": masked_document(r), "messages": r["errors"]}
            for r in rows if r["status"] == "error"
        ],
        "duplicate_rows": [
            {
                "row": r["row"], "document_masked": masked_document(r),
                "support_type": r["support_type"], "support_type_label": support_type_label(r["support_type"]),
                "reason": r["duplicate"]["reason"], "source": r["duplicate"]["source"],
                "first_row": r["duplicate"].get("first_row"),
                "previous_folio": r["duplicate"].get("previous_folio"),
                "decision": r.get("decision"), "justification": r.get("justification"),
            }
            for r in rows if r["status"] == "duplicate"
        ],
        "confirmation": confirmation_summary(batch),
    }


def errors_csv(batch: Batch) -> str:
    """Informe descargable (separador ;) con filas con error y posibles duplicados. Sin cédulas en claro."""
    out = io.StringIO()
    writer = csv.writer(out, delimiter=";", lineterminator="\r\n")
    writer.writerow(["fila", "estado", "documento", "tipo_apoyo", "detalle"])
    for r in batch.rows_preview or []:
        if r["status"] == "error":
            writer.writerow([r["row"], "Con errores", masked_document(r),
                             support_type_label(r.get("support_type")), " | ".join(r["errors"])])
        elif r["status"] == "duplicate":
            writer.writerow([r["row"], "Posible duplicado", masked_document(r),
                             support_type_label(r.get("support_type")), r["duplicate"]["reason"]])
    return out.getvalue()


def parse_mapping_json(value: str | None) -> dict[str, str | None] | None:
    """Mapeo enviado por el cliente como texto JSON en el formulario."""
    if not value or not value.strip():
        return None
    try:
        data = json.loads(value)
    except json.JSONDecodeError as exc:
        raise BatchError(422, "El mapeo de columnas no es un JSON válido.") from exc
    if not isinstance(data, dict) or not all(isinstance(v, (str, type(None))) for v in data.values()):
        raise BatchError(422, "El mapeo de columnas debe ser un objeto {columna: encabezado del archivo}.")
    return data
