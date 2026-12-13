"""«No lo recibí», reportes ciudadanos y alertas de la entidad (Flujo 5, Vistas 1.2, 2.7 y chat Modo 2).

Privacidad:
- `report.description` nunca sale hacia la entidad señalada: sus alertas solo dicen «hay un reporte en
  revisión sobre tu programa». De la disputa ve la entrega y el comentario del beneficiario.
- Reporte anónimo sin sesión: no se guarda persona, IP ni dispositivo.
Clasificación sugerida: reglas por palabras clave (sin LLM); el ente de control la corrige.
Funciones sin dependencias HTTP: hacen flush, no commit.
"""

from __future__ import annotations

import unicodedata
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core import crypto
from app.models import (
    AuditLog, Comuna, Delivery, Dispute, DuplicateAlert, Entity, Municipality, Person, Program, Report,
)
from app.services.citizen import CitizenError
from app.services.deliveries import DUPLICATE_MESSAGE, DeliveryError
from app.services.delivery_rules import COLOMBIA_TZ
from app.services.labels import (
    DELIVERY_STATUS_LABELS, REPORT_KIND_LABELS, REPORT_STATUS_LABELS, SUPPORT_TYPE_LABELS, label,
)

DISPUTE_BUSINESS_DAYS = 5
BUTTON_DESCRIPTION = "La persona indicó que no recibió esta entrega («No lo recibí»)."
OPEN_REPORT_STATUSES = ("received", "in_review", "referred")
DISPUTE_STATUS_LABELS = {
    "open": "Sin respuesta",
    "answered": "Respondida con evidencia",
    "corrected": "Registro corregido",
    "acknowledged": "Problema reconocido",
}
CONTROL_BODIES = ("Procuraduría", "Contraloría", "Fiscalía", "Personería")
SUGGESTED_BODY = {
    "not_received": "Contraloría",
    "charge": "Fiscalía",
    "intermediary": "Procuraduría",
    "conditioning": "Procuraduría",
    "other": "Procuraduría",
}
# Reglas simples por palabras clave (texto sin tildes, en minúsculas). Gana la primera que coincide.
_KEYWORDS = [
    ("conditioning", ("vot", "politic", "candidat", "campana", "concejal", "partido")),
    ("intermediary", ("intermediari", "lider", "se quedo", "la mitad", "una parte", "me quitaron", "tramitador")),
    ("charge", ("cobr", "me pidio", "pagar para", "mil para", "plata para", "comision")),
    ("not_received", ("no recibi", "nunca llego", "no me llego", "no me dieron", "nunca me dieron")),
]
_URGENT = ("amenaz", "matar", "arma", "miedo", "golpe")


# --- Utilidades ------------------------------------------------------------------------------


def _norm(text: str | None) -> str:
    value = unicodedata.normalize("NFKD", (text or "").lower())
    return "".join(c for c in value if not unicodedata.combining(c))


def suggest_classification(kind: str, description: str | None) -> str:
    text = _norm(description)
    for code, words in _KEYWORDS:
        if any(w in text for w in words):
            return code
    return kind


def suggest_priority(classification: str, description: str | None) -> str:
    if any(w in _norm(description) for w in _URGENT) or classification == "conditioning":
        return "high"
    return "medium" if classification in ("charge", "intermediary") else "low"


def group_key(municipality_code: str, comuna_id, neighborhood: str | None, program_id, entity_id) -> str:
    """Municipio + comuna (o barrio) + programa (o entidad): reportes parecidos quedan juntos."""
    place = str(comuna_id) if comuna_id else (_norm(neighborhood).strip() or "-")
    target = str(program_id) if program_id else (f"entity:{entity_id}" if entity_id else "-")
    return f"{municipality_code}|{place}|{target}"


def add_business_days(start: datetime, days: int) -> datetime:
    current = start
    while days > 0:
        current += timedelta(days=1)
        if current.astimezone(COLOMBIA_TZ).weekday() < 5:
            days -= 1
    return current


def business_days_left(now: datetime, due: datetime) -> int:
    """Días hábiles entre hoy y el plazo (negativo si ya pasó)."""
    a, b = now.astimezone(COLOMBIA_TZ).date(), due.astimezone(COLOMBIA_TZ).date()
    sign, lo, hi = (1, a, b) if b >= a else (-1, b, a)
    count, d = 0, lo
    while d < hi:
        d += timedelta(days=1)
        if d.weekday() < 5:
            count += 1
    return sign * count


def report_status_label(report: Report) -> str:
    if report.status == "referred" and report.assigned_control_body:
        return f"Remitido a {report.assigned_control_body}"
    return label(REPORT_STATUS_LABELS, report.status)


def _steps(report: Report) -> list[dict[str, Any]]:
    order = ["received", "in_review", "referred", "closed"]
    idx = order.index(report.status)
    out = []
    for i, code in enumerate(order):
        text = label(REPORT_STATUS_LABELS, code)
        if code == "referred":
            text = f"Remitido a {report.assigned_control_body}" if report.assigned_control_body else "Remitido a un ente de control"
        out.append({"status": code, "label": text, "done": i <= idx, "current": i == idx})
    return out


def report_out(db: Session, report: Report, message: str | None = None) -> dict[str, Any]:
    delivery_folio = db.scalar(select(Delivery.folio).where(Delivery.id == report.delivery_id)) \
        if report.delivery_id else None
    return {
        "folio": report.folio, "kind": report.kind, "kind_label": label(REPORT_KIND_LABELS, report.kind),
        "status": report.status, "status_label": report_status_label(report), "steps": _steps(report),
        "is_anonymous": report.is_anonymous, "delivery_folio": delivery_folio, "created_at": report.created_at,
        "message": message,
    }


# --- «No lo recibí» --------------------------------------------------------------------------


def dispute_delivery(db: Session, *, person_key: str, folio: str, comment: str | None) -> dict[str, Any]:
    delivery = db.scalars(
        select(Delivery).where(Delivery.folio == folio.strip().upper(), Delivery.person_key == person_key)
        .with_for_update()
    ).first()
    if delivery is None:
        raise CitizenError(404, "No encontramos esa entrega entre tus apoyos.")
    if delivery.status not in ("active", "confirmed"):
        current = label(DELIVERY_STATUS_LABELS, delivery.status).lower()
        raise CitizenError(409, f"Esta entrega ya no se puede disputar (está {current}).")

    description = comment or BUTTON_DESCRIPTION
    classification = suggest_classification("not_received", comment)
    report = Report(
        kind="not_received", reporter_person_key=person_key, is_anonymous=True,
        municipality_code=delivery.municipality_code, comuna_id=delivery.comuna_id,
        neighborhood=delivery.neighborhood, approx_date=delivery.delivered_at,
        reported_entity_id=delivery.entity_id, reported_program_id=delivery.program_id,
        description=description, channel="button", suggested_classification=classification,
        priority=suggest_priority(classification, comment), delivery_id=delivery.id, status="received",
        group_key=group_key(delivery.municipality_code, delivery.comuna_id, delivery.neighborhood,
                            delivery.program_id, delivery.entity_id),
    )
    db.add(report)
    db.flush()
    db.refresh(report)
    now = datetime.now(timezone.utc)
    dispute = Dispute(delivery_id=delivery.id, report_id=report.id, citizen_comment=comment,
                      due_at=add_business_days(now, DISPUTE_BUSINESS_DAYS), status="open")
    db.add(dispute)
    before = delivery.status
    delivery.status = "disputed"
    db.add(AuditLog(action="dispute_delivery_citizen", table_name="delivery", record_id=delivery.folio,
                    before={"status": before}, after={"status": "disputed", "report": report.folio}))
    db.flush()
    return {
        "report_folio": report.folio, "delivery_folio": delivery.folio, "delivery_status": delivery.status,
        "delivery_status_label": label(DELIVERY_STATUS_LABELS, delivery.status), "due_at": dispute.due_at,
        "message": f"Creamos el reporte {report.folio}. La entidad tiene 5 días hábiles para responder.",
    }


# --- Reportes del ciudadano ------------------------------------------------------------------


def create_report(db: Session, *, person_key: str | None, data) -> Report:
    if db.get(Municipality, data.municipality_code) is None:
        raise CitizenError(422, "El municipio no existe o no está habilitado en EmpatIA.")
    if data.comuna_id is not None:
        comuna = db.get(Comuna, data.comuna_id)
        if comuna is None or comuna.municipality_code != data.municipality_code:
            raise CitizenError(422, "La comuna no pertenece al municipio elegido.")
    entity_id, program_id = data.reported_entity_id, data.reported_program_id
    if program_id is not None:
        program = db.get(Program, program_id)
        if program is None:
            raise CitizenError(422, "No encontramos ese programa.")
        entity_id = entity_id or program.entity_id
    if entity_id is not None and db.get(Entity, entity_id) is None:
        raise CitizenError(422, "No encontramos esa entidad.")

    delivery = None
    if data.delivery_folio:
        if person_key is None:
            raise CitizenError(401, "Consulta con tu documento para reportar sobre una entrega tuya.")
        delivery = db.scalars(select(Delivery).where(Delivery.folio == data.delivery_folio.strip().upper(),
                                                     Delivery.person_key == person_key)).first()
        if delivery is None:
            raise CitizenError(404, "No encontramos esa entrega entre tus apoyos.")
        entity_id, program_id = delivery.entity_id, delivery.program_id

    classification = suggest_classification(data.kind, data.description)
    report = Report(
        kind=data.kind, reporter_person_key=person_key, is_anonymous=data.is_anonymous,
        municipality_code=data.municipality_code, comuna_id=data.comuna_id, neighborhood=data.neighborhood,
        approx_date=data.approx_date, reported_entity_id=entity_id, reported_program_id=program_id,
        description=data.description.strip(), channel=data.channel, suggested_classification=classification,
        priority=suggest_priority(classification, data.description), status="received",
        delivery_id=delivery.id if delivery else None,
        group_key=group_key(data.municipality_code, data.comuna_id, data.neighborhood, program_id, entity_id),
    )
    db.add(report)
    db.flush()
    db.refresh(report)
    db.add(AuditLog(action="create_report", table_name="report", record_id=report.folio,
                    after={"kind": report.kind, "channel": report.channel, "anonymous": report.is_anonymous}))
    db.flush()
    return report


def own_report(db: Session, *, person_key: str, folio: str, for_update: bool = False) -> Report:
    stmt = select(Report).where(Report.folio == folio.strip().upper(), Report.reporter_person_key == person_key)
    if for_update:
        stmt = stmt.with_for_update()
    report = db.scalars(stmt).first()
    if report is None:
        raise CitizenError(404, "No encontramos ese reporte entre los tuyos.")
    return report


def complete_report(db: Session, *, person_key: str, folio: str, patch) -> Report:
    report = own_report(db, person_key=person_key, folio=folio, for_update=True)
    if report.status == "closed":
        raise CitizenError(409, "Este reporte ya fue cerrado.")
    if patch.description:
        report.description = (patch.description if report.description == BUTTON_DESCRIPTION
                              else f"{report.description}\n\n{patch.description}")
        if report.final_classification is None:
            report.suggested_classification = suggest_classification(report.kind, report.description)
            report.priority = suggest_priority(report.suggested_classification, report.description)
    if patch.neighborhood:
        report.neighborhood = patch.neighborhood
        if report.comuna_id is None:
            report.group_key = group_key(report.municipality_code, None, patch.neighborhood,
                                         report.reported_program_id, report.reported_entity_id)
    if patch.approx_date:
        report.approx_date = patch.approx_date
    if patch.is_anonymous is not None:
        report.is_anonymous = patch.is_anonymous
    db.add(AuditLog(action="complete_report", table_name="report", record_id=report.folio,
                    after={"fields": sorted(k for k, v in patch.model_dump().items() if v is not None)}))
    db.flush()
    db.refresh(report)
    return report


# --- Alertas de la entidad (Vista 2.7) -------------------------------------------------------


def entity_alerts(db: Session, entity: Entity) -> dict[str, Any]:
    now = datetime.now(timezone.utc)
    rows = db.execute(
        select(Dispute, Delivery, Person.doc_type, Person.doc_last4, Program.name, Municipality.name, Comuna.name)
        .join(Delivery, Delivery.id == Dispute.delivery_id)
        .join(Person, Person.person_key == Delivery.person_key)
        .join(Program, Program.id == Delivery.program_id)
        .join(Municipality, Municipality.divipola_code == Delivery.municipality_code)
        .join(Comuna, Comuna.id == Delivery.comuna_id)
        .where(Delivery.entity_id == entity.id, Dispute.status == "open")
        .order_by(Dispute.due_at)
    ).all()
    disputes = [
        {
            "id": dp.id, "delivery_folio": d.folio, "document_masked": crypto.mask(doc_type, last4),
            "program_name": program, "support_type_label": label(SUPPORT_TYPE_LABELS, d.support_type),
            "amount_cop": d.amount_cop, "delivered_at": d.delivered_at, "municipality_name": muni,
            "comuna_name": comuna, "receipt_code": d.receipt_code, "citizen_comment": dp.citizen_comment,
            "status": dp.status, "status_label": DISPUTE_STATUS_LABELS[dp.status], "due_at": dp.due_at,
            "business_days_left": business_days_left(now, dp.due_at), "overdue": now > dp.due_at,
            "created_at": dp.created_at,
        }
        for dp, d, doc_type, last4, program, muni, comuna in rows
    ]
    alerts = db.execute(
        select(DuplicateAlert, Person.doc_type, Person.doc_last4)
        .join(Person, Person.person_key == DuplicateAlert.person_key)
        .where(DuplicateAlert.entity_id == entity.id, DuplicateAlert.decision == "pending")
        .order_by(DuplicateAlert.created_at.desc())
    ).all()
    duplicate_alerts = [
        {"id": a.id, "document_masked": crypto.mask(doc_type, last4), "support_type": a.support_type,
         "support_type_label": label(SUPPORT_TYPE_LABELS, a.support_type), "message": DUPLICATE_MESSAGE,
         "created_at": a.created_at}
        for a, doc_type, last4 in alerts
    ]
    # Reportes ciudadanos que no son disputas: solo un conteo por programa, sin texto ni folio.
    notices = db.execute(
        select(Report.reported_program_id, Program.name, func.count())
        .outerjoin(Program, Program.id == Report.reported_program_id)
        .where(Report.reported_entity_id == entity.id, Report.status.in_(OPEN_REPORT_STATUSES),
               ~select(Dispute.id).where(Dispute.report_id == Report.id).exists())
        .group_by(Report.reported_program_id, Program.name)
    ).all()
    report_notices = [
        {"program_id": pid, "program_name": name, "count": count,
         "message": "Hay un reporte en revisión sobre tu programa." if count == 1
         else f"Hay {count} reportes en revisión sobre tu programa."}
        for pid, name, count in notices
    ]
    return {"disputes": disputes, "duplicate_alerts": duplicate_alerts, "report_notices": report_notices}


def respond_dispute(db: Session, entity: Entity, user, dispute_id: uuid.UUID, *, response: str,
                    status: str) -> dict[str, Any]:
    dispute = db.scalars(
        select(Dispute).join(Delivery, Delivery.id == Dispute.delivery_id)
        .where(Dispute.id == dispute_id, Delivery.entity_id == entity.id).with_for_update(of=Dispute)
    ).first()
    if dispute is None:
        raise DeliveryError(404, "No encontramos esa disputa en las entregas de su entidad.")
    if dispute.status != "open":
        raise DeliveryError(409, "Esta disputa ya fue respondida.")
    now = datetime.now(timezone.utc)
    dispute.entity_response = response.strip()
    dispute.responded_at = now
    dispute.status = status
    db.add(AuditLog(user_id=user.id, action="respond_dispute", table_name="dispute", record_id=str(dispute.id),
                    before={"status": "open"}, after={"status": status}))
    db.flush()
    on_time = now <= dispute.due_at
    return {"id": dispute.id, "status": status, "status_label": DISPUTE_STATUS_LABELS[status],
            "responded_at": now, "on_time": on_time,
            "message": "Respuesta registrada." + ("" if on_time else " Se registró fuera del plazo de 5 días hábiles.")}
