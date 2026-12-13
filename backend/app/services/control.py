"""Vista del ente de control (Flujo 6, Vistas 3.1 a 3.4) y «Ver identidad».

Todo el sistema, hasta barrio, con documentos enmascarados. La única vía a la identidad es
`reveal_identity`: un registro a la vez, motivo obligatorio, `identity_access` + `audit_log`.
Funciones sin dependencias HTTP: hacen flush, no commit.
"""

from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Any

from sqlalchemy import and_, case, func, or_, select
from sqlalchemy.orm import Session, aliased

from app.core import crypto
from app.models import (
    AppUser, AuditLog, Comuna, Delivery, Dispute, DuplicateAlert, Entity, IdentityAccess, Municipality, Person,
    Program, Report, Request, VaultIdentity,
)
from app.services.deliveries import DeliveryError
from app.services.labels import ENTITY_KIND_LABELS, REPORT_KIND_LABELS, SUPPORT_TYPE_LABELS, label
from app.services.reports import (
    DISPUTE_STATUS_LABELS, SUGGESTED_BODY, report_status_label,
)

CHANNEL_LABELS = {"button": "No lo recibí (botón)", "form": "Formulario", "chat": "Chat"}
PRIORITY_LABELS = {"low": "Baja", "medium": "Media", "high": "Alta"}


# --- Indicador de riesgo por entidad (Vista 3.4) ---------------------------------------------


def risk_entities(db: Session, limit: int | None = None) -> list[dict[str, Any]]:
    now = datetime.now(timezone.utc)
    deliveries = (
        select(Delivery.entity_id.label("entity_id"), func.count().label("n"),
               func.max(Delivery.created_at).label("last_at"))
        .where(Delivery.status != "cancelled").group_by(Delivery.entity_id).subquery()
    )
    disputes = (
        select(
            Delivery.entity_id.label("entity_id"), func.count().label("n"),
            func.count().filter(and_(Dispute.responded_at.is_not(None),
                                     Dispute.responded_at <= Dispute.due_at)).label("on_time"),
            func.count().filter(or_(Dispute.responded_at.is_not(None), Dispute.due_at < now)).label("evaluable"),
        )
        .join(Delivery, Delivery.id == Dispute.delivery_id).group_by(Delivery.entity_id).subquery()
    )
    reports = (
        select(Report.reported_entity_id.label("entity_id"), func.count().label("n"))
        .where(Report.reported_entity_id.is_not(None),
               ~select(Dispute.id).where(Dispute.report_id == Report.id).exists())
        .group_by(Report.reported_entity_id).subquery()
    )
    d_n = func.coalesce(disputes.c.n, 0)
    r_n = func.coalesce(reports.c.n, 0)
    ratio = (d_n + r_n) * 1.0 / deliveries.c.n
    stmt = (
        select(Entity, deliveries.c.n, deliveries.c.last_at, d_n, r_n, disputes.c.on_time, disputes.c.evaluable,
               ratio.label("ratio"))
        .join(deliveries, deliveries.c.entity_id == Entity.id)
        .outerjoin(disputes, disputes.c.entity_id == Entity.id)
        .outerjoin(reports, reports.c.entity_id == Entity.id)
        .order_by(ratio.desc(), deliveries.c.n.desc())
    )
    if limit:
        stmt = stmt.limit(limit)
    out = []
    for entity, n, last_at, nd, nr, on_time, evaluable, r in db.execute(stmt).all():
        out.append({
            "entity_id": entity.id, "entity_name": entity.name,
            "entity_kind_label": label(ENTITY_KIND_LABELS, entity.kind), "deliveries": n, "disputes": nd,
            "reports": nr, "risk_ratio": round(float(r), 4), "risk_pct": round(float(r) * 100, 1),
            "disputes_on_time_pct": round(100 * on_time / evaluable, 1) if evaluable else None,
            "last_delivery_at": last_at,
        })
    return out


def summary(db: Session) -> dict[str, Any]:
    now = datetime.now(timezone.utc)
    open_reports = db.scalar(select(func.count()).select_from(Report).where(Report.status.in_(("received", "in_review"))))
    priority = db.scalar(select(func.count()).select_from(Report).where(
        Report.status.in_(("received", "in_review")), Report.priority == "high"))
    disputes, unanswered, overdue = db.execute(select(
        func.count(), func.count().filter(Dispute.status == "open"),
        func.count().filter(and_(Dispute.status == "open", Dispute.due_at < now)),
    ).select_from(Dispute)).one()
    justified = db.scalar(select(func.count()).select_from(DuplicateAlert).where(
        DuplicateAlert.decision == "registered_justified"))
    return {"open_reports": open_reports, "priority_reports": priority, "disputes": disputes,
            "disputes_unanswered": unanswered, "disputes_overdue": overdue, "justified_duplicates": justified,
            "top_entities": risk_entities(db, limit=5)}


# --- Reportes (Vista 3.2) --------------------------------------------------------------------


def _report_query():
    reporter = aliased(Person)
    return (
        select(Report, Municipality.name, Comuna.name, Entity.name, Program.name, Delivery.folio,
               reporter.doc_type, reporter.doc_last4)
        .join(Municipality, Municipality.divipola_code == Report.municipality_code)
        .outerjoin(Comuna, Comuna.id == Report.comuna_id)
        .outerjoin(Entity, Entity.id == Report.reported_entity_id)
        .outerjoin(Program, Program.id == Report.reported_program_id)
        .outerjoin(Delivery, Delivery.id == Report.delivery_id)
        .outerjoin(reporter, reporter.person_key == Report.reporter_person_key)
    )


def _report_item(row) -> dict[str, Any]:
    r, muni, comuna, entity, program, delivery_folio, doc_type, last4 = row
    return {
        "folio": r.folio, "kind": r.kind, "kind_label": label(REPORT_KIND_LABELS, r.kind), "channel": r.channel,
        "channel_label": label(CHANNEL_LABELS, r.channel), "municipality_name": muni, "comuna_name": comuna,
        "neighborhood": r.neighborhood, "approx_date": r.approx_date, "entity_name": entity,
        "program_name": program, "delivery_folio": delivery_folio, "description": r.description,
        "is_anonymous": r.is_anonymous,
        "reporter_masked": crypto.mask(doc_type, last4) if (doc_type and not r.is_anonymous) else None,
        "suggested_classification": r.suggested_classification,
        "suggested_classification_label": label(REPORT_KIND_LABELS, r.suggested_classification)
        if r.suggested_classification else None,
        "suggested_control_body": SUGGESTED_BODY.get(r.final_classification or r.suggested_classification or r.kind),
        "final_classification": r.final_classification,
        "final_classification_label": label(REPORT_KIND_LABELS, r.final_classification)
        if r.final_classification else None,
        "assigned_control_body": r.assigned_control_body, "status": r.status,
        "status_label": report_status_label(r), "priority": r.priority,
        "priority_label": label(PRIORITY_LABELS, r.priority) if r.priority else None, "created_at": r.created_at,
    }


def reports(db: Session, *, status: str | None, limit: int) -> dict[str, Any]:
    stmt = _report_query()
    if status:
        stmt = stmt.where(Report.status == status)
    rows = db.execute(stmt.order_by(Report.created_at.desc()).limit(limit)).all()
    groups: dict[str, dict[str, Any]] = {}
    for row in rows:
        item = _report_item(row)
        r = row[0]
        key = r.group_key or r.folio
        if key not in groups:
            place = item["comuna_name"] or item["neighborhood"] or "Sin barrio"
            target = item["program_name"] or item["entity_name"] or "Sin programa"
            groups[key] = {"group_key": key, "label": f"{item['municipality_name']} · {place} · {target}",
                           "count": 0, "reports": []}
        groups[key]["count"] += 1
        groups[key]["reports"].append(item)
    ordered = sorted(groups.values(), key=lambda g: (-g["count"], g["reports"][0]["created_at"]))
    return {"total": len(rows), "groups": ordered}


def update_report(db: Session, user: AppUser, folio: str, patch) -> dict[str, Any]:
    report = db.scalars(select(Report).where(Report.folio == folio.strip().upper()).with_for_update()).first()
    if report is None:
        raise DeliveryError(404, "No encontramos ese reporte.")
    changes = {k: v for k, v in patch.model_dump().items() if v is not None}
    if not changes:
        raise DeliveryError(422, "No hay cambios para guardar.")
    before = {k: getattr(report, k) for k in changes}
    for k, v in changes.items():
        setattr(report, k, v)
    if report.status == "referred" and not report.assigned_control_body:
        report.assigned_control_body = SUGGESTED_BODY.get(
            report.final_classification or report.suggested_classification or report.kind, "Procuraduría")
        changes["assigned_control_body"] = report.assigned_control_body
    db.add(AuditLog(user_id=user.id, action="update_report", table_name="report", record_id=report.folio,
                    before=before, after=changes))
    db.flush()
    db.refresh(report)
    return _report_item(db.execute(_report_query().where(Report.id == report.id)).one())


# --- Disputas y duplicados (Vista 3.3) -------------------------------------------------------


def disputes(db: Session, limit: int) -> list[dict[str, Any]]:
    now = datetime.now(timezone.utc)
    rows = db.execute(
        select(Dispute, Delivery, Entity.name, Program.name, Person.doc_type, Person.doc_last4, Municipality.name,
               Comuna.name)
        .join(Delivery, Delivery.id == Dispute.delivery_id)
        .join(Entity, Entity.id == Delivery.entity_id)
        .join(Program, Program.id == Delivery.program_id)
        .join(Person, Person.person_key == Delivery.person_key)
        .join(Municipality, Municipality.divipola_code == Delivery.municipality_code)
        .join(Comuna, Comuna.id == Delivery.comuna_id)
        .order_by(case((Dispute.status == "open", 0), else_=1), Dispute.due_at)
        .limit(limit)
    ).all()
    out = []
    for dp, d, entity, program, doc_type, last4, muni, comuna in rows:
        overdue = (dp.responded_at is None and now > dp.due_at) or (
            dp.responded_at is not None and dp.responded_at > dp.due_at)
        out.append({
            "id": dp.id, "delivery_folio": d.folio, "entity_name": entity, "program_name": program,
            "document_masked": crypto.mask(doc_type, last4), "amount_cop": d.amount_cop,
            "delivered_at": d.delivered_at, "municipality_name": muni, "comuna_name": comuna,
            "citizen_comment": dp.citizen_comment, "entity_response": dp.entity_response,
            "responded_at": dp.responded_at, "status": dp.status, "status_label": DISPUTE_STATUS_LABELS[dp.status],
            "due_at": dp.due_at, "days_elapsed": max(0, ((dp.responded_at or now) - dp.created_at).days),
            "overdue": overdue, "created_at": dp.created_at,
        })
    return out


def justified_duplicates(db: Session, limit: int) -> list[dict[str, Any]]:
    previous = aliased(Delivery)
    attempted = aliased(Delivery)
    previous_entity = aliased(Entity)
    rows = db.execute(
        select(DuplicateAlert, Person.doc_type, Person.doc_last4, Entity.name, AppUser.email, attempted.folio,
               previous.folio, previous_entity.name)
        .join(Person, Person.person_key == DuplicateAlert.person_key)
        .join(Entity, Entity.id == DuplicateAlert.entity_id)
        .outerjoin(AppUser, AppUser.id == DuplicateAlert.decided_by)
        .outerjoin(attempted, attempted.id == DuplicateAlert.attempted_delivery_id)
        .join(previous, previous.id == DuplicateAlert.previous_delivery_id)
        .join(previous_entity, previous_entity.id == previous.entity_id)
        .where(DuplicateAlert.decision == "registered_justified")
        .order_by(DuplicateAlert.decided_at.desc().nulls_last())
        .limit(limit)
    ).all()
    return [
        {"id": a.id, "document_masked": crypto.mask(doc_type, last4), "support_type": a.support_type,
         "support_type_label": label(SUPPORT_TYPE_LABELS, a.support_type), "entity_name": entity,
         "decided_by_email": email, "justification": a.justification, "decided_at": a.decided_at,
         "attempted_delivery_folio": att_folio, "previous_delivery_folio": prev_folio,
         "previous_entity_name": prev_entity}
        for a, doc_type, last4, entity, email, att_folio, prev_folio, prev_entity in rows
    ]


# --- «Ver identidad» -------------------------------------------------------------------------

_RECORD_TABLES = {"entrega": "delivery", "solicitud": "request", "duplicado": "duplicate_alert"}


def _person_key_for(db: Session, record_type: str, record_id: str) -> str | None:
    if record_type == "entrega":
        return db.scalar(select(Delivery.person_key).where(Delivery.folio == record_id.strip().upper()))
    if record_type == "solicitud":
        return db.scalar(select(Request.person_key).where(Request.folio == record_id.strip().upper()))
    try:
        alert_id = uuid.UUID(record_id)
    except ValueError:
        return None
    return db.scalar(select(DuplicateAlert.person_key).where(DuplicateAlert.id == alert_id))


def reveal_identity(db: Session, user: AppUser, record_type: str, record_id: str, reason: str) -> dict[str, Any]:
    person_key = _person_key_for(db, record_type, record_id)
    if person_key is None:
        raise DeliveryError(404, "No encontramos ese registro.")
    vault = db.get(VaultIdentity, person_key)
    if vault is None:
        raise DeliveryError(404, "Este registro no tiene datos de identidad en la bóveda.")
    try:
        identity = crypto.decrypt_identity(vault.ciphertext, vault.nonce, person_key, vault.key_version)
    except crypto.CryptoError as exc:
        raise DeliveryError(409, "No se pudo descifrar la identidad de este registro.") from exc
    person = db.get(Person, person_key)
    access = IdentityAccess(user_id=user.id, role=user.role, person_key=person_key, reason=reason)
    db.add(access)
    # Sin datos de identidad en la bitácora: solo qué registro, quién y por qué.
    db.add(AuditLog(user_id=user.id, action="reveal_identity", table_name=_RECORD_TABLES[record_type],
                    record_id=record_id, after={"reason": reason}))
    db.flush()
    db.refresh(access)
    return {
        "record_type": record_type, "record_id": record_id, "full_name": identity.get("full_name"),
        "doc_type": identity.get("doc_type") or person.doc_type, "doc_number": identity.get("doc_number"),
        "phone": identity.get("phone"), "accessed_at": access.accessed_at,
        "message": "Este acceso quedó en la bitácora con su usuario, la fecha y el motivo.",
    }
