"""Bandeja de solicitudes, ficha del caso, revisión y «Marcar como entregada» (Flujo 3, Vista 2.5).

Aislamiento: la entidad solo ve solicitudes de sus programas (program.entity_id = user.entity_id).
La entrega se crea con `deliveries.register_delivery` (mismas reglas y duplicados que la Vista 2.6);
el número de documento se toma de la bóveda dentro del servidor y nunca sale en la respuesta.
Funciones sin dependencias HTTP: hacen flush, no commit.
"""

from __future__ import annotations

from datetime import datetime
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core import crypto
from app.models import (
    AppUser, AuditLog, Comuna, Delivery, Entity, Municipality, Person, ProductiveUnit, Program, Request,
    RequestEvent, Review, VaultIdentity, ViewLog,
)
from app.schemas.deliveries import DeliveryCreateIn
from app.services import deliveries as delivery_svc
from app.services.chat import traza as chat_traza
from app.services.deliveries import DeliveryError
from app.services.delivery_rules import COLOMBIA_TZ, today_colombia
from app.services.labels import (
    FORMALITY_LABELS, LOSS_LABELS, LOSS_RANGE_LABELS, MODALITY_LABELS, ORIGIN_LABELS, REQUEST_STATUS_LABELS,
    SUPPORT_TYPE_LABELS, TRADE_LABELS, label,
)

OPEN_STATUSES = ("received", "missing_evidence", "in_review", "info_pending")
NOT_FOUND = "No encontramos esa solicitud en los programas de su entidad."

CHECKLIST = [
    ("existed_before", "El puesto existía antes del sismo"),
    ("damage_visible", "El daño es visible o está bien explicado"),
    ("evidence_matches", "Las pruebas corresponden a la persona y al lugar"),
    ("support_fits", "El apoyo pedido corresponde a la necesidad"),
]
DECISION_STATUS = {"approve": "approved", "reject": "rejected", "request_info": "info_pending"}
DECISION_LABELS = {"approve": "Aprobada", "reject": "Rechazada", "request_info": "Se pidió información"}


def _days_since(at: datetime) -> int:
    return max(0, (today_colombia() - at.astimezone(COLOMBIA_TZ).date()).days)


def _base_query():
    return (
        select(Request, Person.doc_type, Person.doc_last4, Program, ProductiveUnit, Municipality.name, Comuna)
        .join(Person, Person.person_key == Request.person_key)
        .join(Program, Program.id == Request.program_id)
        .join(ProductiveUnit, ProductiveUnit.id == Request.productive_unit_id)
        .join(Municipality, Municipality.divipola_code == ProductiveUnit.municipality_code)
        .join(Comuna, Comuna.id == ProductiveUnit.comuna_id)
    )


# --- Bandeja ---------------------------------------------------------------------------------


def inbox(db: Session, entity: Entity, *, status: str | None, program_id, comuna_id, limit: int,
          offset: int) -> dict[str, Any]:
    conditions = [Program.entity_id == entity.id]
    if status:
        conditions.append(Request.status == status)
    if program_id:
        conditions.append(Request.program_id == program_id)
    if comuna_id:
        conditions.append(ProductiveUnit.comuna_id == comuna_id)
    stmt = _base_query().where(*conditions)
    total = db.scalar(select(func.count()).select_from(stmt.subquery()))
    rows = db.execute(stmt.order_by(Request.created_at.asc()).limit(limit).offset(offset)).all()
    items = [
        {
            "folio": r.folio, "document_masked": crypto.mask(doc_type, last4), "program_id": r.program_id,
            "program_name": program.name, "support_type": r.support_type,
            "support_type_label": label(SUPPORT_TYPE_LABELS, r.support_type), "municipality_name": muni,
            "comuna_id": comuna.id, "comuna_name": comuna.name, "trade_label": label(TRADE_LABELS, unit.trade),
            "channel": r.channel, "channel_label": label(ORIGIN_LABELS, r.channel), "status": r.status,
            "status_label": label(REQUEST_STATUS_LABELS, r.status), "created_at": r.created_at,
            "days_waiting": _days_since(r.created_at),
        }
        for r, doc_type, last4, program, unit, muni, comuna in rows
    ]
    return {"items": items, "total": total, "limit": limit, "offset": offset}


# --- Ficha -----------------------------------------------------------------------------------


def _get_row(db: Session, entity: Entity, folio: str, *, for_update: bool = False):
    stmt = _base_query().where(Request.folio == folio.strip().upper(), Program.entity_id == entity.id)
    if for_update:
        stmt = stmt.with_for_update(of=Request)
    row = db.execute(stmt).first()
    if row is None:
        raise DeliveryError(404, NOT_FOUND)
    return row


def _checks(db: Session, request: Request, unit: ProductiveUnit) -> list[dict[str, Any]]:
    previous = db.scalar(
        select(func.count()).select_from(Delivery).where(
            Delivery.person_key == request.person_key, Delivery.support_type == request.support_type,
            Delivery.status != "cancelled",
            (Delivery.request_id.is_(None)) | (Delivery.request_id != request.id),
        )
    )
    checks = request.auto_checks or {}
    type_label = label(SUPPORT_TYPE_LABELS, request.support_type).lower()
    return [
        {"code": "registered", "ok": True, "label": f"Registrado en EmpatIA ({unit.folio})"},
        {"code": "previous_support", "ok": previous == 0,
         "label": "Sin apoyos previos" if previous == 0 else f"Ya recibió {type_label}"},
        {"code": "rud", "ok": checks.get("rud"), "label": checks.get("rud_note") or "Sin datos RUD"},
    ]


def case_file(db: Session, entity: Entity, user: AppUser, folio: str) -> dict[str, Any]:
    r, doc_type, last4, program, unit, muni, comuna = _get_row(db, entity, folio)
    db.add(ViewLog(user_id=user.id, role=user.role, entity_id=user.entity_id, record_table="request",
                   record_id=r.folio))
    db.flush()
    events = db.scalars(
        select(RequestEvent).where(RequestEvent.request_id == r.id).order_by(RequestEvent.at, RequestEvent.id)
    ).all()
    reviews = db.scalars(select(Review).where(Review.request_id == r.id).order_by(Review.created_at)).all()
    delivery_folio = db.scalar(select(Delivery.folio).where(Delivery.request_id == r.id))
    return {
        "folio": r.folio, "document_masked": crypto.mask(doc_type, last4), "status": r.status,
        "status_label": label(REQUEST_STATUS_LABELS, r.status), "support_type": r.support_type,
        "support_type_label": label(SUPPORT_TYPE_LABELS, r.support_type), "program_id": program.id,
        "program_name": program.name, "suggested_amount_cop": program.amount_per_person_cop,
        "municipality_name": muni, "comuna_name": comuna.name, "channel": r.channel,
        "channel_label": label(ORIGIN_LABELS, r.channel), "created_at": r.created_at,
        "days_waiting": _days_since(r.created_at),
        "registration": {
            "folio": unit.folio, "formality": unit.formality, "formality_label": label(FORMALITY_LABELS, unit.formality),
            "modality": unit.modality,
            "modality_label": label(MODALITY_LABELS, unit.modality) if unit.modality else None,
            "trade": unit.trade, "trade_label": unit.trade_other or label(TRADE_LABELS, unit.trade),
            "losses": [label(LOSS_LABELS, x) for x in (unit.losses or [])],
            "estimated_loss_label": label(LOSS_RANGE_LABELS, unit.estimated_loss_range),
        },
        "checks": _checks(db, r, unit), "narrative": r.narrative,
        "desired_benefit": (r.form_fields or {}).get("desired_benefit"),
        "chat_trace": chat_traza.leer(db, (r.form_fields or {}).get("chat_conversation_id")),
        "checklist": [{"code": c, "label": t} for c, t in CHECKLIST],
        "timeline": [{"status": e.status, "status_label": label(REQUEST_STATUS_LABELS, e.status), "note": e.note,
                      "at": e.at} for e in events],
        "reviews": [{"decision": v.decision, "decision_label": DECISION_LABELS[v.decision], "reason": v.reason,
                     "checklist": v.checklist or {}, "created_at": v.created_at} for v in reviews],
        "delivery_folio": delivery_folio,
        "can_review": r.status in OPEN_STATUSES, "can_deliver": r.status == "approved",
    }


# --- Revisión --------------------------------------------------------------------------------


def review(db: Session, entity: Entity, user: AppUser, folio: str, *, checklist: dict[str, bool],
           decision: str, reason: str | None) -> dict[str, Any]:
    r = _get_row(db, entity, folio, for_update=True)[0]
    if r.status not in OPEN_STATUSES:
        raise DeliveryError(409, f"Esta solicitud ya está «{label(REQUEST_STATUS_LABELS, r.status)}».")
    if decision == "reject" and not reason:
        raise DeliveryError(422, "Indique el motivo del rechazo: es el que verá la persona.")
    before = r.status
    r.status = DECISION_STATUS[decision]
    db.add(Review(request_id=r.id, reviewer_user_id=user.id, checklist=checklist, decision=decision, reason=reason))
    note = {"approve": "Aprobada por la entidad", "reject": f"No aprobada: {reason}",
            "request_info": f"La entidad pide información: {reason or 'revisa tu solicitud'}"}[decision]
    db.add(RequestEvent(request_id=r.id, status=r.status, note=note, actor_user_id=user.id,
                        at=func.clock_timestamp()))
    db.add(AuditLog(user_id=user.id, action="review_request", table_name="request", record_id=r.folio,
                    before={"status": before}, after={"status": r.status, "decision": decision}))
    db.flush()
    message = {"approve": "Solicitud aprobada. Ya puedes marcarla como entregada.",
               "reject": "Solicitud rechazada. La persona verá el motivo.",
               "request_info": "Se pidió información a la persona."}[decision]
    return {"folio": r.folio, "decision": decision, "decision_label": DECISION_LABELS[decision],
            "status": r.status, "status_label": label(REQUEST_STATUS_LABELS, r.status), "message": message}


# --- Marcar como entregada -------------------------------------------------------------------


def _default_details(support_type: str, request: Request, receipt: str | None) -> dict[str, Any]:
    ref = f"Aprobado en la solicitud {request.folio}"
    return {
        "transfer": {"medium": "bank", "transaction_number": receipt or request.folio},
        "working_capital": {"intended_use": ref},
        "rent": {"months": 1},
        "repair": {"repaired_item": "Puesto o local"},
        "humanitarian_kit": {"contents": ref},
        "tax_relief": {"tax": "Industria y comercio", "period": str(today_colombia().year)},
    }.get(support_type, {})


def deliver(db: Session, entity: Entity, user: AppUser, folio: str, *, amount_cop: int | None,
            delivered_at, receipt_code: str | None, details: dict) -> dict[str, Any] | delivery_svc.DuplicateDetected:
    r, doc_type, _last4, program, unit, _muni, _comuna = _get_row(db, entity, folio, for_update=True)
    if r.status != "approved":
        raise DeliveryError(409, "Primero apruebe la solicitud para marcarla como entregada.")
    amount = amount_cop if amount_cop is not None else program.amount_per_person_cop
    if not amount:
        raise DeliveryError(422, "Indique el valor entregado.")
    vault = db.get(VaultIdentity, r.person_key)
    try:
        identity = crypto.decrypt_identity(vault.ciphertext, vault.nonce, r.person_key, vault.key_version)
        doc_number = identity["doc_number"]
    except (AttributeError, KeyError, crypto.CryptoError) as exc:
        raise DeliveryError(409, "No pudimos verificar la identidad de la persona para registrar la entrega.") from exc

    merged = {**_default_details(r.support_type, r, receipt_code), **(details or {})}
    if r.support_type == "rent":
        merged.setdefault("monthly_amount_cop", amount)
    data = DeliveryCreateIn(
        program_id=program.id, doc_type=doc_type, doc_number=doc_number, support_type=r.support_type,
        amount_cop=amount, delivered_at=delivered_at or today_colombia(), details=merged,
        municipality_code=unit.municipality_code, zone="urban", comuna_id=unit.comuna_id,
        receipt_code=receipt_code,
    )
    result = delivery_svc.register_delivery(db, entity, user, data)
    if isinstance(result, delivery_svc.DuplicateDetected):
        return result
    result.request_id = r.id
    r.status = "delivered"
    db.add(RequestEvent(request_id=r.id, status="delivered", note=f"Entregada ({result.folio})",
                        actor_user_id=user.id, at=func.clock_timestamp()))
    db.add(AuditLog(user_id=user.id, action="deliver_request", table_name="request", record_id=r.folio,
                    before={"status": "approved"}, after={"status": "delivered", "delivery": result.folio}))
    db.flush()
    return {
        "request_folio": r.folio, "request_status": r.status,
        "request_status_label": label(REQUEST_STATUS_LABELS, r.status),
        "delivery": delivery_svc.delivery_out(db, entity, result),
        "message": f"Entrega {result.folio} creada y ligada a la solicitud.",
    }
