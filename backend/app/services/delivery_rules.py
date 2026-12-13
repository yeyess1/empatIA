"""Reglas de negocio de una entrega, comunes a la carga masiva (lotes) y al registro individual.

Reciben valores ya interpretados (fechas, montos, códigos) y devuelven mensajes en español; no
leen CSV ni conocen HTTP. Los lotes las usan por fila (`services/batches.py`) y el registro
individual las usa antes de guardar (`services/deliveries.py`), para que ambas vías apliquen
exactamente las mismas condiciones.
"""

from __future__ import annotations

import re
from collections.abc import Iterable
from datetime import date, datetime, timedelta, timezone

from app.models import Agreement, Entity, Program
from app.models.entities import PRIVATE_KINDS

EARTHQUAKE_DATE = date(2026, 8, 10)
COLOMBIA_TZ = timezone(timedelta(hours=-5))

SUPPORT_TYPE_LABELS = {
    "transfer": "Transferencia",
    "working_capital": "Capital de trabajo",
    "rent": "Arriendo",
    "repair": "Reparación",
    "credit": "Crédito",
    "humanitarian_kit": "Kit humanitario",
    "tax_relief": "Alivio tributario",
    "other": "Otro",
}

# «Otro» es un tipo propio: no tiene que estar en la lista del programa ni en el alcance por tipo del
# convenio (lo acotan el municipio, la comuna y la vigencia). Para duplicados solo se compara con
# otras entregas «Otro» de la misma persona (find_previous_delivery compara support_type exacto).
OPEN_SUPPORT_TYPE = "other"

NO_AGREEMENT_MESSAGE = (
    "No hay un convenio activo que cubra este municipio, este tipo de apoyo y esta fecha de entrega."
)


def today_colombia() -> date:
    return datetime.now(COLOMBIA_TZ).date()


def support_type_label(code: str | None) -> str:
    return SUPPORT_TYPE_LABELS.get(code or "", code or "")


def legal_basis_for(entity: Entity) -> str | None:
    """public (entidad pública), A (convenio) o B (autorización). None = no puede registrar entregas."""
    if entity.kind == "public":
        return "public"
    if entity.kind in PRIVATE_KINDS and entity.legal_route in ("A", "B"):
        return entity.legal_route
    return None


def document_number_errors(doc_type: str, raw: str) -> list[str]:
    """Número de documento: vacío, notación científica de Excel, longitud y caracteres por tipo."""
    raw = (raw or "").strip()
    if not raw:
        return ["Falta el número de documento."]
    if re.search(r"\d[eE][+-]?\d", raw):
        return ["El documento está en notación científica (p. ej. 1,08E+09). "
                "Guarde la columna como texto en Excel."]
    if doc_type == "CC":
        if not re.fullmatch(r"[\d.\s-]+", raw):
            return ["La cédula solo debe tener números."]
        digits = re.sub(r"\D", "", raw)
        if not 5 <= len(digits) <= 10:
            return ["La cédula debe tener entre 5 y 10 dígitos."]
    else:
        clean = re.sub(r"[^0-9A-Za-z]", "", raw)
        if not 4 <= len(clean) <= 15:
            return [f"El documento {doc_type} debe tener entre 4 y 15 letras o números."]
    return []


def amount_errors(amount: int) -> list[str]:
    return ["El valor debe ser mayor que cero."] if amount <= 0 else []


# Tipos cuyo valor es opcional y que pueden ser una donación en especie sin valor estimado.
# Los demás (transferencia, arriendo, crédito, y capital de trabajo y alivio tributario de datos
# anteriores) siempre llevan valor.
OPTIONAL_AMOUNT_TYPES = frozenset({"humanitarian_kit", "repair", "other"})


def delivery_amount_errors(support_type: str, amount: int | None, in_kind: bool) -> list[str]:
    """Valor de una entrega: obligatorio según el tipo; en especie = sin valor (NULL, nunca 0)."""
    if support_type not in OPTIONAL_AMOUNT_TYPES:
        if in_kind:
            return [f"Un apoyo de {support_type_label(support_type).lower()} no puede registrarse en especie: "
                    "indique el valor."]
        return ["Indique el valor entregado."] if amount is None else amount_errors(amount)
    if in_kind and amount is not None:
        return ["Una donación en especie no lleva valor: deje el valor vacío."]
    return [] if amount is None else amount_errors(amount)


def delivery_date_errors(delivered: date, today: date) -> list[str]:
    if not EARTHQUAKE_DATE <= delivered <= today:
        return [f"La fecha de entrega debe estar entre el 10/08/2026 (sismo) y hoy "
                f"({today.strftime('%d/%m/%Y')})."]
    return []


def program_errors(
    program: Program, support_type: str | None, municipality_code: str | None, municipality_name: str | None
) -> list[str]:
    """El tipo de apoyo y el municipio deben estar dentro del programa (listas vacías = sin límite)."""
    errors: list[str] = []
    if (support_type and support_type != OPEN_SUPPORT_TYPE and program.support_types
            and support_type not in program.support_types):
        errors.append(f"El programa «{program.name}» no entrega {support_type_label(support_type).lower()}.")
    if municipality_code and program.municipalities and municipality_code not in program.municipalities:
        errors.append(f"El programa «{program.name}» no cubre el municipio {municipality_name}.")
    return errors


def find_covering_agreement(
    agreements: Iterable[Agreement], municipality_code: str, support_type: str, on: date
) -> Agreement | None:
    """Ruta A: primer convenio (ya filtrado como activo) cuyo alcance y vigencia cubren la entrega."""
    for a in agreements:
        if (municipality_code in (a.scope_municipalities or [])
                and (support_type == OPEN_SUPPORT_TYPE or support_type in (a.scope_support_types or []))
                and a.valid_from <= on <= a.valid_to):
            return a
    return None


def consent_errors(
    medium: str | None, support_code: str | None, consent_date: date | None,
    delivered: date | None, today: date,
) -> list[str]:
    """Ruta B: medio, código del soporte y fecha de la autorización (anterior o igual a la entrega)."""
    errors: list[str] = []
    if not medium:
        errors.append("Falta el medio de la autorización (Ruta B).")
    if not support_code:
        errors.append("Falta el código del soporte de autorización (Ruta B).")
    if consent_date is None:
        errors.append("Falta la fecha de la autorización o no es válida (Ruta B).")
    elif consent_date > today or (delivered and consent_date > delivered):
        errors.append("La autorización debe ser anterior o igual a la fecha de entrega.")
    return errors
