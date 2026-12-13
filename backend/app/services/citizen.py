"""Consulta ciudadana sin cuenta, «Mi espacio» y «Sí lo recibí» (Flujo 1, pasos 1-3b).

Privacidad (02-solucion §Privacidad): mensaje genérico, límite de intentos y sesiones de 15 min.
- La respuesta de fallo es idéntica si la persona no existe, no tiene fecha registrada o la fecha
  no coincide; el trabajo hecho es el mismo en los tres casos (HMAC + 1 lectura + 1 inserción).
- El límite de intentos se cuenta en audit_log (sin estado en memoria: Vercel serverless), con un
  HMAC de la IP, nunca la IP en claro.
"""

import hashlib
import hmac
from datetime import date, datetime

from sqlalchemy import func, select, text
from sqlalchemy.orm import Session

from app.core import crypto
from app.models import (
    AuditLog, Comuna, Delivery, Entity, Person, ProductiveUnit, Program, Report, Request, RequestEvent,
)
from app.schemas.citizen import (
    CitizenDelivery, CitizenProductiveUnit, CitizenReport, CitizenRequest, CitizenSpace,
)
from app.services.labels import (
    DELIVERY_STATUS_LABELS, REPORT_KIND_LABELS, REPORT_STATUS_LABELS, REQUEST_STATUS_LABELS,
    SUPPORT_TYPE_LABELS, TRADE_LABELS, label,
)

FAILED_ACTION = "consulta_fallida"
MAX_FAILED_ATTEMPTS = 5
WINDOW_MINUTES = 15

NOT_FOUND_MESSAGE = "No encontramos apoyos registrados con esos datos"
TOO_MANY_MESSAGE = "Demasiados intentos. Intenta de nuevo en 15 minutos."
_DUMMY_HMAC = "0" * 64


class CitizenError(Exception):
    def __init__(self, status_code: int, message: str):
        super().__init__(message)
        self.status_code = status_code
        self.message = message


# --- Límite de intentos ----------------------------------------------------------------------


def ip_fingerprint(ip: str) -> str:
    """HMAC de la IP con etiqueta propia: permite contar intentos sin guardar la IP."""
    secret = crypto._hmac_secret()
    return hmac.new(secret, f"consulta-ip:{ip}".encode("utf-8"), hashlib.sha256).hexdigest()


def recent_failures(db: Session, fingerprint: str) -> int:
    return db.scalar(
        select(func.count())
        .select_from(AuditLog)
        .where(
            AuditLog.action == FAILED_ACTION,
            AuditLog.record_id == fingerprint,
            AuditLog.at > func.now() - text(f"interval '{WINDOW_MINUTES} minutes'"),
        )
    ) or 0


def record_failure(db: Session, fingerprint: str) -> None:
    """Cuenta un intento fallido (consulta o registro con fecha distinta). El llamador hace commit."""
    db.add(AuditLog(action=FAILED_ACTION, table_name="person", record_id=fingerprint))
    db.flush()



def check_rate_limit(db: Session, ip: str) -> str:
    """Lanza 429 si la red ya tiene 5 fallos en 15 min. Devuelve la huella de la IP para contar fallos.

    Lo comparten /consulta y /registro: un mismo contador por red, para que el registro no sirva
    para adivinar fechas de expedición.
    """
    fingerprint = ip_fingerprint(ip)
    if recent_failures(db, fingerprint) >= MAX_FAILED_ATTEMPTS:
        raise CitizenError(429, TOO_MANY_MESSAGE)
    return fingerprint


# --- Consulta --------------------------------------------------------------------------------


def lookup(db: Session, *, doc_type: str, doc_number: str, issue_date: date, ip: str) -> Person:
    """Devuelve la persona si documento + fecha coinciden. Si no, registra el fallo y lanza 404.

    El llamador debe hacer commit también en el caso de error (para que el fallo cuente).
    """
    fingerprint = check_rate_limit(db, ip)

    try:
        key = crypto.person_key(doc_type, doc_number)
    except ValueError:
        key = crypto.person_key("CC", "0")  # mismo trabajo, nunca coincide con una persona real
    expected = crypto.issue_date_hmac(key, issue_date)
    person = db.get(Person, key)
    stored = person.issue_date_hmac if person is not None and person.issue_date_hmac else _DUMMY_HMAC
    matches = hmac.compare_digest(expected, stored)
    if person is None or not person.issue_date_hmac or not matches:
        record_failure(db, fingerprint)
        raise CitizenError(404, NOT_FOUND_MESSAGE)
    return person


def _delivery_out(delivery: Delivery, entity_name: str, program_name: str) -> CitizenDelivery:
    return CitizenDelivery(
        folio=delivery.folio,
        support_type=delivery.support_type,
        support_type_label=label(SUPPORT_TYPE_LABELS, delivery.support_type),
        amount_cop=delivery.amount_cop,
        in_kind=delivery.in_kind,
        delivered_at=delivery.delivered_at,
        entity_name=entity_name,
        program_name=program_name,
        status=delivery.status,
        status_label=label(DELIVERY_STATUS_LABELS, delivery.status),
        can_confirm=delivery.status == "active",
        can_dispute=delivery.status == "active",
    )


def build_space(db: Session, person: Person, session_expires_at: datetime) -> CitizenSpace:
    key = person.person_key
    deliveries = db.execute(
        select(Delivery, Entity.name, Program.name)
        .join(Entity, Entity.id == Delivery.entity_id)
        .join(Program, Program.id == Delivery.program_id)
        .where(Delivery.person_key == key)
        .order_by(Delivery.delivered_at.desc(), Delivery.folio.desc())
    ).all()
    requests = db.execute(
        select(Request, Program.name, Entity.name)
        .outerjoin(Program, Program.id == Request.program_id)
        .outerjoin(Entity, Entity.id == Program.entity_id)
        .where(Request.person_key == key)
        .order_by(Request.created_at.desc())
    ).all()
    # Nota de la última decisión de cada solicitud (p. ej. el motivo del rechazo).
    notes: dict = {}
    if requests:
        for request_id, note in db.execute(
            select(RequestEvent.request_id, RequestEvent.note)
            .where(RequestEvent.request_id.in_([r.id for r, _, _ in requests]))
            .order_by(RequestEvent.at, RequestEvent.id)
        ).all():
            notes[request_id] = note
    reports = db.scalars(
        select(Report).where(Report.reporter_person_key == key).order_by(Report.created_at.desc())
    ).all()
    units = db.execute(
        select(ProductiveUnit, Comuna.name)
        .join(Comuna, Comuna.id == ProductiveUnit.comuna_id)
        .where(ProductiveUnit.person_key == key)
        .order_by(ProductiveUnit.created_at)
    ).all()

    return CitizenSpace(
        masked=crypto.mask(person.doc_type, person.doc_last4),
        registered=bool(person.is_registered or units),
        deliveries=[_delivery_out(d, entity, program) for d, entity, program in deliveries],
        requests=[
            CitizenRequest(
                folio=r.folio, status=r.status, status_label=label(REQUEST_STATUS_LABELS, r.status),
                support_type=r.support_type, support_type_label=label(SUPPORT_TYPE_LABELS, r.support_type),
                created_at=r.created_at, program_name=program_name, entity_name=entity_name,
                updated_at=r.updated_at, desired_benefit=(r.form_fields or {}).get("desired_benefit"),
                status_note=notes.get(r.id) if r.status in ("rejected", "info_pending", "missing_evidence") else None,
            )
            for r, program_name, entity_name in requests
        ],
        reports=[
            CitizenReport(
                folio=r.folio, kind=r.kind, kind_label=label(REPORT_KIND_LABELS, r.kind),
                status=r.status, status_label=label(REPORT_STATUS_LABELS, r.status), created_at=r.created_at,
            )
            for r in reports
        ],
        productive_units=[
            CitizenProductiveUnit(
                folio=u.folio, trade=u.trade, trade_label=label(TRADE_LABELS, u.trade), comuna=comuna,
                id=u.id, municipality_code=u.municipality_code, losses=list(u.losses or []),
            )
            for u, comuna in units
        ],
        session_expires_at=session_expires_at,
    )


# --- «Sí lo recibí» --------------------------------------------------------------------------


def confirm_delivery(db: Session, *, person_key: str, folio: str) -> CitizenDelivery:
    row = db.execute(
        select(Delivery, Entity.name, Program.name)
        .join(Entity, Entity.id == Delivery.entity_id)
        .join(Program, Program.id == Delivery.program_id)
        .where(Delivery.folio == folio.strip().upper(), Delivery.person_key == person_key)
        .with_for_update(of=Delivery)
    ).first()
    if row is None:
        raise CitizenError(404, "No encontramos esa entrega entre tus apoyos.")
    delivery, entity_name, program_name = row
    if delivery.status != "active":
        current = label(DELIVERY_STATUS_LABELS, delivery.status).lower()
        raise CitizenError(409, f"Esta entrega ya no se puede confirmar (está {current}).")

    delivery.status = "confirmed"
    delivery.confirmed_at = func.now()
    db.add(AuditLog(
        action="confirm_delivery_citizen", table_name="delivery", record_id=delivery.folio,
        before={"status": "active"}, after={"status": "confirmed", "by": "citizen"},
    ))
    db.flush()
    db.refresh(delivery)
    return _delivery_out(delivery, entity_name, program_name)
