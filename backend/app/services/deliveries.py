"""Registro individual de entregas (Flujo 4, Vista 2.6), alertas de duplicado e inicio de la entidad.

Las reglas de validación son las mismas de la carga masiva (`services/delivery_rules.py`) y la de
duplicado es `find_previous_delivery`. Funciones sin dependencias HTTP: hacen flush, no commit.

Privacidad: la alerta de duplicado nunca revela folio, entidad ni monto de la entrega previa; el
documento se guarda como HMAC (person_key) y solo se muestra enmascarado (CC ****0101).
"""

from __future__ import annotations

import uuid
from dataclasses import dataclass
from datetime import date, datetime, timezone
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.orm import Session

from app.core import crypto
from app.models import (
    Agreement, AppUser, AuditLog, Comuna, Delivery, Dispute, DuplicateAlert, Entity, Municipality, Person,
    Program, Request, ViewLog,
)
from app.schemas.deliveries import DeliveryCreateIn
from app.services.delivery_rules import (
    NO_AGREEMENT_MESSAGE, consent_errors, delivery_amount_errors, delivery_date_errors, document_number_errors,
    find_covering_agreement, legal_basis_for, program_errors, support_type_label, today_colombia,
)
from app.services.duplicates import find_previous_delivery
from app.services.labels import (
    BENEFICIARY_KIND_LABELS, DELIVERY_STATUS_ENTITY_LABELS, DUPLICATE_DECISION_LABELS, ENTITY_KIND_LABELS,
    LEGAL_BASIS_LABELS, SUPPORT_TYPE_LABELS, TRANSFER_MEDIUM_LABELS, ZONE_LABELS, label,
)

DUPLICATE_MESSAGE = "Esta persona ya recibió este tipo de apoyo."
OTHER_SPEC_MAX = 80
OTHER_DESCRIPTION_MAX = 500
OTHER_UNIT_MAX = 60
PENDING_REQUEST_STATUSES = ("received", "missing_evidence", "in_review", "info_pending")
_FEMININE_HEADS = {"alcaldia", "alcaldía", "gobernación", "gobernacion", "secretaría", "secretaria", "unidad",
                   "agencia", "superintendencia", "contraloría", "procuraduría", "defensoría", "personería"}
_MASCULINE_HEADS = {"ministerio", "departamento", "instituto", "fondo", "servicio", "municipio"}


class DeliveryError(Exception):
    """Error de negocio con código HTTP sugerido y mensaje en español."""

    def __init__(self, status_code: int, message: str):
        super().__init__(message)
        self.status_code = status_code
        self.message = message


@dataclass
class DuplicateDetected:
    """No se creó la entrega: hay una previa del mismo tipo. Se responde 409 con esta alerta."""

    alert: DuplicateAlert
    document_masked: str


# --- Entidad y encabezado legal --------------------------------------------------------------


def get_entity(db: Session, user: AppUser) -> Entity:
    entity = db.get(Entity, user.entity_id) if user.entity_id else None
    if entity is None:
        raise DeliveryError(403, "Su usuario no está asociado a una entidad.")
    return entity


def _active_agreements(db: Session, entity: Entity) -> list[Agreement]:
    return list(db.scalars(
        select(Agreement)
        .where(Agreement.private_entity_id == entity.id, Agreement.status == "active")
        .order_by(Agreement.valid_to.desc())
    ))


def header_agreement(agreements: list[Agreement], today: date) -> Agreement | None:
    """Convenio del encabezado: el vigente hoy que vence más tarde; si ninguno está vigente, el más reciente."""
    current = [a for a in agreements if a.valid_from <= today <= a.valid_to]
    return (current or agreements or [None])[0]


def _in_charge_of(public_name: str) -> str:
    head = public_name.split(" ", 1)[0].lower()
    if head in _FEMININE_HEADS:
        return f"Encargada de la {public_name}"
    if head in _MASCULINE_HEADS:
        return f"Encargada del {public_name}"
    return f"Encargada de {public_name}"


def legal_header(entity: Entity, legal_basis: str | None, agreement: Agreement | None,
                 public_entity_name: str | None) -> str:
    """«Fundación Ejemplo · Encargada de la Alcaldía de Pereira · Convenio N.° 045-2026 · Vigente hasta 31/03/2027»."""
    if legal_basis == "public":
        return f"{entity.name} · Entidad pública"
    if legal_basis == "A":
        if agreement is None:
            return f"{entity.name} · Ruta A · Sin convenio vigente"
        return (f"{entity.name} · {_in_charge_of(public_entity_name or '')} · Convenio N.° {agreement.number} · "
                f"Vigente hasta {agreement.valid_to.strftime('%d/%m/%Y')}")
    if legal_basis == "B":
        return f"{entity.name} · Responsable del tratamiento · Ruta B (autorización del titular)"
    return f"{entity.name} · No habilitada para registrar entregas"


def _municipality_names(db: Session, codes: set[str]) -> dict[str, str]:
    if not codes:
        return {}
    return dict(db.execute(
        select(Municipality.divipola_code, Municipality.name).where(Municipality.divipola_code.in_(codes))
    ).all())


def _codes(values: list[str] | None, catalog: dict[str, str]) -> list[dict[str, str]]:
    return [{"code": v, "label": label(catalog, v)} for v in values or []]


def _munis(values: list[str] | None, names: dict[str, str]) -> list[dict[str, str]]:
    return [{"code": v, "name": names.get(v, v)} for v in values or []]


def my_entity(db: Session, entity: Entity) -> dict[str, Any]:
    """Encabezado automático, convenio (Ruta A) y programas abiertos de la entidad."""
    today = today_colombia()
    basis = legal_basis_for(entity)
    agreement = header_agreement(_active_agreements(db, entity), today) if basis == "A" else None
    public = db.get(Entity, agreement.public_entity_id) if agreement else None
    programs = list(db.scalars(
        select(Program).where(Program.entity_id == entity.id, Program.is_open.is_(True)).order_by(Program.name)
    ))
    names = _municipality_names(db, {m for p in programs for m in p.municipalities or []}
                                | set(agreement.scope_municipalities if agreement else []))
    return {
        "id": entity.id, "name": entity.name, "kind": entity.kind,
        "kind_label": label(ENTITY_KIND_LABELS, entity.kind),
        "legal_basis": basis,
        "legal_basis_label": LEGAL_BASIS_LABELS.get(basis) if basis else None,
        "header": legal_header(entity, basis, agreement, public.name if public else None),
        "requires_consent": basis == "B",
        "agreement": None if agreement is None else {
            "id": agreement.id, "number": agreement.number,
            "public_entity_id": agreement.public_entity_id, "public_entity_name": public.name if public else "",
            "valid_from": agreement.valid_from, "valid_to": agreement.valid_to,
            "days_to_expire": (agreement.valid_to - today).days,
            "scope_municipalities": _munis(agreement.scope_municipalities, names),
            "scope_support_types": _codes(agreement.scope_support_types, SUPPORT_TYPE_LABELS),
        },
        "programs": [
            {
                "id": p.id, "name": p.name,
                "support_types": _codes(p.support_types, SUPPORT_TYPE_LABELS),
                "municipalities": _munis(p.municipalities, names),
                "comuna_ids": p.comuna_ids, "amount_per_person_cop": p.amount_per_person_cop,
                "slots": p.slots, "valid_from": p.valid_from, "valid_to": p.valid_to,
            }
            for p in programs
        ],
    }


def entity_summary(db: Session, entity: Entity) -> dict[str, Any]:
    """Cifras de «Inicio de la entidad»."""
    count, total, in_kind = db.execute(
        select(func.count(), func.coalesce(func.sum(Delivery.amount_cop), 0),
               func.count().filter(Delivery.in_kind.is_(True)))
        .where(Delivery.entity_id == entity.id, Delivery.status != "cancelled")
    ).one()
    alerts = dict(db.execute(
        select(DuplicateAlert.decision, func.count())
        .where(DuplicateAlert.entity_id == entity.id)
        .group_by(DuplicateAlert.decision)
    ).all())
    open_disputes = db.scalar(
        select(func.count()).select_from(Dispute).join(Delivery, Delivery.id == Dispute.delivery_id)
        .where(Delivery.entity_id == entity.id, Dispute.status == "open")
    )
    program_ids = select(Program.id).where(Program.entity_id == entity.id)
    pending_requests = db.scalar(
        select(func.count()).select_from(Request)
        .where(Request.program_id.in_(program_ids), Request.status.in_(PENDING_REQUEST_STATUSES))
    )
    active_programs = db.scalar(
        select(func.count()).select_from(Program).where(Program.entity_id == entity.id, Program.is_open.is_(True))
    )
    days = None
    if legal_basis_for(entity) == "A":
        agreement = header_agreement(_active_agreements(db, entity), today_colombia())
        days = (agreement.valid_to - today_colombia()).days if agreement else None
    return {
        "deliveries": count, "total_amount_cop": int(total), "in_kind_deliveries": in_kind,
        "active_programs": active_programs,
        "duplicates_avoided": alerts.get("cancelled", 0),
        "pending_duplicate_alerts": alerts.get("pending", 0),
        "open_disputes": open_disputes, "pending_requests": pending_requests,
        "agreement_days_to_expire": days,
    }


# --- Campos por tipo de apoyo (Vista 2.6) ----------------------------------------------------


def _text(details: dict[str, Any], key: str) -> str | None:
    value = details.get(key)
    if value is None or isinstance(value, (dict, list, bool)):
        return None
    return str(value).strip()[:200] or None


def _number(details: dict[str, Any], key: str, *, integer: bool = True) -> float | int | None:
    value = details.get(key)
    if isinstance(value, bool) or value is None:
        return None
    try:
        number = float(str(value).replace(",", "."))
    except ValueError:
        return None
    if integer:
        return int(number) if number.is_integer() else None
    return number


def details_errors(support_type: str, details: dict[str, Any]) -> tuple[dict[str, Any], list[str]]:
    """Valida las claves mínimas por tipo de apoyo. Devuelve solo las claves conocidas (sin datos extra)."""
    clean: dict[str, Any] = {}
    errors: list[str] = []
    d = details or {}

    def need_text(key: str, message: str) -> None:
        value = _text(d, key)
        if value is None:
            errors.append(message)
        else:
            clean[key] = value

    def optional_text(key: str) -> None:
        if (value := _text(d, key)) is not None:
            clean[key] = value

    if support_type == "transfer":
        medium = _text(d, "medium")
        if medium not in TRANSFER_MEDIUM_LABELS:
            errors.append("Indique el medio de la transferencia: banco, billetera digital o giro.")
        else:
            clean["medium"] = medium
        need_text("transaction_number", "Falta el número de la transacción.")
    elif support_type == "working_capital":
        need_text("intended_use", "Indique el uso previsto del capital de trabajo.")
    elif support_type == "rent":
        monthly, months = _number(d, "monthly_amount_cop"), _number(d, "months")
        if monthly is None or monthly <= 0:
            errors.append("Indique el valor mensual del arriendo (mayor que cero).")
        else:
            clean["monthly_amount_cop"] = monthly
        if months is None or not 1 <= months <= 24:
            errors.append("Indique el número de meses de arriendo (entre 1 y 24).")
        else:
            clean["months"] = months
    elif support_type == "repair":
        need_text("repaired_item", "Indique qué se reparó.")
        optional_text("materials")
    elif support_type == "credit":
        rate, term = _number(d, "interest_rate", integer=False), _number(d, "term_months")
        if rate is None or rate < 0:
            errors.append("Indique la tasa de interés del crédito.")
        else:
            clean["interest_rate"] = rate
        if term is None or term <= 0:
            errors.append("Indique el plazo del crédito en meses.")
        else:
            clean["term_months"] = term
        need_text("financial_institution", "Indique la entidad financiera del crédito.")
    elif support_type == "humanitarian_kit":
        need_text("contents", "Indique el contenido del kit humanitario.")
    elif support_type == "tax_relief":
        need_text("tax", "Indique el impuesto del alivio tributario.")
        need_text("period", "Indique el periodo del alivio tributario.")
    elif support_type == "other":
        # «Otro»: qué se entregó (máx. 80), descripción (máx. 500) y unidad o cantidad (opcional).
        for key, limit, missing, too_long in (
            ("specification", OTHER_SPEC_MAX, "Indique qué apoyo entregó.",
             f"El apoyo entregado debe tener máximo {OTHER_SPEC_MAX} caracteres."),
            ("description", OTHER_DESCRIPTION_MAX, "Describa el apoyo que entregó.",
             f"La descripción debe tener máximo {OTHER_DESCRIPTION_MAX} caracteres."),
        ):
            raw = d.get(key)
            value = str(raw).strip() if isinstance(raw, (str, int, float)) and not isinstance(raw, bool) else ""
            if not value:
                errors.append(missing)
            elif len(value) > limit:
                errors.append(too_long)
            else:
                clean[key] = value
        if (unit := _text(d, "unit")) is not None:
            clean["unit"] = unit[:OTHER_UNIT_MAX]
    return clean, errors


# --- Registrar una entrega -------------------------------------------------------------------


def _get_program(db: Session, entity: Entity, program_id: uuid.UUID) -> Program:
    program = db.scalars(
        select(Program).where(Program.id == program_id, Program.entity_id == entity.id)
    ).first()
    if program is None:
        raise DeliveryError(404, "No encontramos ese programa en su entidad.")
    if not program.is_open:
        raise DeliveryError(422, f"El programa «{program.name}» está cerrado y no recibe nuevas entregas.")
    return program


def _pending_alert(db: Session, entity: Entity, alert_id: uuid.UUID) -> DuplicateAlert:
    alert = db.scalars(
        select(DuplicateAlert)
        .where(DuplicateAlert.id == alert_id, DuplicateAlert.entity_id == entity.id)
        .with_for_update()
    ).first()
    if alert is None:
        raise DeliveryError(404, "No encontramos esa alerta de duplicado en su entidad.")
    if alert.decision != "pending":
        raise DeliveryError(409, "Esta alerta de duplicado ya fue resuelta.")
    return alert


def register_delivery(
    db: Session, entity: Entity, user: AppUser, data: DeliveryCreateIn
) -> Delivery | DuplicateDetected:
    """Valida, revisa duplicados y crea la entrega. Si hay duplicado sin resolución, crea (o reutiliza)
    la alerta pendiente y no crea la entrega.
    """
    basis = legal_basis_for(entity)
    if basis is None:
        raise DeliveryError(403, "Su entidad no está habilitada para registrar entregas.")
    program = _get_program(db, entity, data.program_id)
    today = today_colombia()

    errors: list[str] = []
    errors += document_number_errors(data.doc_type, data.doc_number)
    errors += delivery_amount_errors(data.support_type, data.amount_cop, data.in_kind)
    errors += delivery_date_errors(data.delivered_at, today)

    municipality = db.get(Municipality, data.municipality_code)
    if municipality is None:
        errors.append(f"El municipio {data.municipality_code} no existe en DIVIPOLA o no está habilitado.")
    comuna = db.get(Comuna, data.comuna_id)
    if comuna is None or (municipality and comuna.municipality_code != municipality.divipola_code):
        errors.append("La comuna no pertenece al municipio elegido.")
    errors += program_errors(program, data.support_type, data.municipality_code,
                             municipality.name if municipality else data.municipality_code)
    if program.comuna_ids and comuna is not None and comuna.id not in program.comuna_ids:
        errors.append(f"El programa «{program.name}» no cubre la comuna {comuna.name}.")
    details, detail_errors = details_errors(data.support_type, data.details)
    errors += detail_errors

    agreement: Agreement | None = None
    if basis == "A" and municipality is not None:
        agreement = find_covering_agreement(
            _active_agreements(db, entity), data.municipality_code, data.support_type, data.delivered_at
        )
        if agreement is None:
            errors.append(NO_AGREEMENT_MESSAGE)
    consent = data.consent
    if basis == "B":
        errors += consent_errors(consent.medium.strip() if consent else None,
                                 consent.support_code.strip() if consent else None,
                                 consent.date if consent else None, data.delivered_at, today)
        if consent is not None and not consent.custody_declared:
            errors.append("Declare que su entidad custodia el soporte de la autorización (Ruta B).")
    if errors:
        raise DeliveryError(422, " ".join(errors))

    pk = crypto.person_key(data.doc_type, data.doc_number)
    last4 = crypto.last4(crypto.normalize_doc(data.doc_type, data.doc_number))
    masked = crypto.mask(data.doc_type, last4)
    now = datetime.now(timezone.utc)

    resolution = data.duplicate_resolution
    alert: DuplicateAlert | None = None
    if resolution is not None:
        alert = _pending_alert(db, entity, resolution.alert_id)
        if alert.person_key != pk or alert.support_type != data.support_type:
            raise DeliveryError(422, "La alerta de duplicado no corresponde a esta persona y este tipo de apoyo.")
    else:
        previous = find_previous_delivery(db, pk, data.support_type)
        if previous is not None:
            # Reintentos del mismo formulario reutilizan la alerta pendiente (no inflan el contador).
            alert = db.scalars(
                select(DuplicateAlert).where(
                    DuplicateAlert.entity_id == entity.id, DuplicateAlert.person_key == pk,
                    DuplicateAlert.support_type == data.support_type, DuplicateAlert.decision == "pending",
                    DuplicateAlert.batch_id.is_(None),
                )
            ).first()
            if alert is None:
                alert = DuplicateAlert(
                    person_key=pk, entity_id=entity.id, support_type=data.support_type,
                    previous_delivery_id=previous.id, decision="pending",
                )
                db.add(alert)
                db.flush()
                db.add(AuditLog(user_id=user.id, action="create_duplicate_alert", table_name="duplicate_alert",
                                record_id=str(alert.id),
                                after={"support_type": data.support_type, "decision": "pending"}))
                db.flush()
            return DuplicateDetected(alert=alert, document_masked=masked)

    # Persona seudonimizada: se crea si no existe; completa el municipio si faltaba.
    stmt = pg_insert(Person).values(
        person_key=pk, doc_type=data.doc_type, doc_last4=last4, municipality_code=data.municipality_code,
        is_registered=False,
    )
    db.execute(stmt.on_conflict_do_update(
        index_elements=[Person.person_key],
        set_={"municipality_code": func.coalesce(Person.municipality_code, stmt.excluded.municipality_code)},
    ))

    delivery = Delivery(
        person_key=pk, beneficiary_kind=data.beneficiary_kind, entity_id=entity.id, program_id=program.id,
        agreement_id=agreement.id if agreement else None, support_type=data.support_type,
        amount_cop=None if data.in_kind else data.amount_cop, in_kind=data.in_kind,
        details=details, delivered_at=data.delivered_at,
        municipality_code=data.municipality_code, zone=data.zone, comuna_id=data.comuna_id,
        neighborhood=(data.neighborhood or "").strip() or None,
        receipt_code=(data.receipt_code or "").strip() or None, legal_basis=basis, status="active",
        registered_by_user_id=user.id,
    )
    if basis == "B" and consent is not None:
        delivery.consent_medium = consent.medium.strip()
        delivery.consent_date = consent.date
        delivery.consent_support_code = consent.support_code.strip()
        delivery.consent_collected_by = (consent.collected_by or "").strip() or None
    db.add(delivery)
    db.flush()
    db.refresh(delivery)

    db.add(AuditLog(user_id=user.id, action="create_delivery", table_name="delivery", record_id=delivery.folio,
                    after={"support_type": delivery.support_type, "amount_cop": delivery.amount_cop,
                           "in_kind": delivery.in_kind,
                           "program_id": str(program.id), "legal_basis": basis,
                           "duplicate_alert_id": str(alert.id) if alert else None}))
    if alert is not None and resolution is not None:
        alert.decision = "registered_justified"
        alert.justification = resolution.justification
        alert.attempted_delivery_id = delivery.id
        alert.decided_by = user.id
        alert.decided_at = now
        db.add(AuditLog(user_id=user.id, action="decide_duplicate_alert", table_name="duplicate_alert",
                        record_id=str(alert.id), before={"decision": "pending"},
                        after={"decision": "registered_justified", "attempted_delivery": delivery.folio}))
    db.flush()
    return delivery


def cancel_alert(db: Session, entity: Entity, user: AppUser, alert_id: uuid.UUID) -> DuplicateAlert:
    """«Cancelar»: no se crea la entrega y cuenta como duplicado evitado."""
    alert = _pending_alert(db, entity, alert_id)
    alert.decision = "cancelled"
    alert.decided_by = user.id
    alert.decided_at = datetime.now(timezone.utc)
    db.add(AuditLog(user_id=user.id, action="decide_duplicate_alert", table_name="duplicate_alert",
                    record_id=str(alert.id), before={"decision": "pending"}, after={"decision": "cancelled"}))
    db.flush()
    return alert


def alert_decision_out(alert: DuplicateAlert) -> dict[str, Any]:
    message = ("No se creó el registro. Sumamos un duplicado evitado." if alert.decision == "cancelled"
               else "Entrega registrada con justificación.")
    return {
        "alert_id": alert.id, "decision": alert.decision,
        "decision_label": label(DUPLICATE_DECISION_LABELS, alert.decision),
        "decided_at": alert.decided_at, "message": message,
    }


def duplicate_out(dup: DuplicateDetected) -> dict[str, Any]:
    """Cuerpo del 409. Sin folio, entidad ni monto de la entrega previa (Vista 2.7)."""
    return {
        "alert_id": str(dup.alert.id), "message": DUPLICATE_MESSAGE,
        "support_type": dup.alert.support_type,
        "support_type_label": support_type_label(dup.alert.support_type),
        "document_masked": dup.document_masked, "options": ["cancel", "register"],
    }


# --- Consultar entregas ----------------------------------------------------------------------


def _row_query():
    return (
        select(Delivery, Person.doc_type, Person.doc_last4, Program.name, Municipality, Comuna.name)
        .join(Person, Person.person_key == Delivery.person_key)
        .join(Program, Program.id == Delivery.program_id)
        .join(Municipality, Municipality.divipola_code == Delivery.municipality_code)
        .join(Comuna, Comuna.id == Delivery.comuna_id)
    )


def list_deliveries(
    db: Session, entity: Entity, *, program_id: uuid.UUID | None, support_type: str | None,
    status: str | None, limit: int, offset: int,
) -> dict[str, Any]:
    conditions = [Delivery.entity_id == entity.id]
    if program_id is not None:
        conditions.append(Delivery.program_id == program_id)
    if support_type is not None:
        conditions.append(Delivery.support_type == support_type)
    if status is not None:
        conditions.append(Delivery.status == status)
    total = db.scalar(select(func.count()).select_from(Delivery).where(*conditions))
    rows = db.execute(
        _row_query().where(*conditions)
        .order_by(Delivery.delivered_at.desc(), Delivery.created_at.desc(), Delivery.folio.desc())
        .limit(limit).offset(offset)
    ).all()
    items = [
        {
            "id": d.id, "folio": d.folio, "document_masked": crypto.mask(doc_type, last4),
            "program_id": d.program_id, "program_name": program_name, "support_type": d.support_type,
            "support_type_label": support_type_label(d.support_type), "amount_cop": d.amount_cop,
            "in_kind": d.in_kind, "delivered_at": d.delivered_at, "municipality_name": muni.name, "comuna_name": comuna_name,
            "legal_basis": d.legal_basis, "status": d.status,
            "status_label": label(DELIVERY_STATUS_ENTITY_LABELS, d.status), "from_batch": d.batch_id is not None,
        }
        for d, doc_type, last4, program_name, muni, comuna_name in rows
    ]
    return {"items": items, "total": total, "limit": limit, "offset": offset}


def delivery_out(db: Session, entity: Entity, delivery: Delivery) -> dict[str, Any]:
    d, doc_type, last4, program_name, muni, comuna_name = db.execute(
        _row_query().where(Delivery.id == delivery.id)
    ).one()
    agreement = db.get(Agreement, d.agreement_id) if d.agreement_id else None
    public = db.get(Entity, agreement.public_entity_id) if agreement else None
    justification = db.scalar(
        select(DuplicateAlert.justification).where(
            DuplicateAlert.attempted_delivery_id == d.id, DuplicateAlert.decision == "registered_justified"
        ).limit(1)
    )
    return {
        "id": d.id, "folio": d.folio, "document_masked": crypto.mask(doc_type, last4),
        "beneficiary_kind": d.beneficiary_kind,
        "beneficiary_kind_label": label(BENEFICIARY_KIND_LABELS, d.beneficiary_kind),
        "program_id": d.program_id, "program_name": program_name,
        "support_type": d.support_type, "support_type_label": support_type_label(d.support_type),
        "amount_cop": d.amount_cop, "in_kind": d.in_kind, "delivered_at": d.delivered_at,
        "details": d.details or {},
        "department_name": muni.department_name, "municipality_code": muni.divipola_code,
        "municipality_name": muni.name, "zone": d.zone, "zone_label": label(ZONE_LABELS, d.zone),
        "comuna_id": d.comuna_id, "comuna_name": comuna_name, "neighborhood": d.neighborhood,
        "receipt_code": d.receipt_code, "legal_basis": d.legal_basis,
        "legal_basis_label": label(LEGAL_BASIS_LABELS, d.legal_basis),
        "legal_header": legal_header(entity, d.legal_basis, agreement, public.name if public else None),
        "agreement_number": agreement.number if agreement else None,
        "status": d.status, "status_label": label(DELIVERY_STATUS_ENTITY_LABELS, d.status),
        "duplicate_justification": justification, "batch_id": d.batch_id, "created_at": d.created_at,
    }


def get_delivery(db: Session, entity: Entity, folio: str) -> Delivery:
    delivery = db.scalars(
        select(Delivery).where(Delivery.folio == folio.strip().upper(), Delivery.entity_id == entity.id)
    ).first()
    if delivery is None:
        raise DeliveryError(404, "No encontramos esa entrega en su entidad.")
    return delivery


def log_view(db: Session, user: AppUser, delivery: Delivery) -> None:
    """Log de visualizaciones (solo inserción): quién abrió la entrega."""
    db.add(ViewLog(user_id=user.id, role=user.role, entity_id=user.entity_id, record_table="delivery",
                   record_id=delivery.folio))
    db.flush()
