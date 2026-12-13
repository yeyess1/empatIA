"""Ofertas de apoyo de una entidad (Flujo 11, Vista 2.8) y sugerencia de beneficiarios (Vista 2.9).

Una oferta es un `program` de la entidad del usuario. Aparece en GET /api/v1/programas (Flujo 2) cuando
está abierta y vigente. Ruta A: el convenio activo debe cubrir el municipio, el tipo de apoyo y las fechas.
"""

import uuid
from datetime import date

from sqlalchemy import func, select, text
from sqlalchemy.orm import Session

from app.core import crypto
from app.models import Agreement, AppUser, AuditLog, Comuna, Delivery, Entity, Municipality, Program
from app.schemas.offers import OfferCreate, OfferOut, OfferPatch, SuggestionOut, SuggestionsOut
from app.schemas.requests import NamedCode, NamedId, SupportTypeInfo
from app.services.delivery_rules import today_colombia
from app.services.labels import (
    FORMALITY_LABELS, LOSS_LABELS, LOSS_RANGE_LABELS, SUPPORT_TYPE_DESCRIPTIONS, SUPPORT_TYPE_LABELS, TRADE_LABELS,
    label,
)

OFFER_STATUS_LABELS = {
    "published": "Publicada",
    "scheduled": "Programada",
    "closed": "Cerrada",
    "expired": "Vencida",
}
SUGGESTION_LIMIT = 30
SUGGESTION_NOTE = "Solo es una sugerencia: la entidad decide a quién apoyar."


class OfferError(Exception):
    def __init__(self, status_code: int, message: str):
        super().__init__(message)
        self.status_code = status_code
        self.message = message


def _entity(db: Session, user: AppUser) -> Entity:
    entity = db.get(Entity, user.entity_id) if user.entity_id else None
    if entity is None:
        raise OfferError(403, "Su usuario no está asociado a una entidad.")
    if entity.kind not in ("public", "foundation", "company"):
        raise OfferError(403, "Solo las entidades que entregan apoyos pueden publicar ofertas.")
    return entity


def _fmt_date(d: date) -> str:
    return d.strftime("%d/%m/%Y")


def _status(program: Program, today: date) -> tuple[str, str]:
    if not program.is_open:
        return "closed", OFFER_STATUS_LABELS["closed"]
    if program.valid_to is not None and program.valid_to < today:
        return "expired", OFFER_STATUS_LABELS["expired"]
    if program.valid_from is not None and program.valid_from > today:
        return "scheduled", f"Programada (abre el {_fmt_date(program.valid_from)})"
    return "published", OFFER_STATUS_LABELS["published"]


def _to_out(db: Session, programs: list[Program]) -> list[OfferOut]:
    if not programs:
        return []
    ids = [p.id for p in programs]
    taken = dict(db.execute(
        select(Delivery.program_id, func.count())
        .where(Delivery.program_id.in_(ids), Delivery.status != "cancelled")
        .group_by(Delivery.program_id)
    ).all())
    muni_names = dict(db.execute(select(Municipality.divipola_code, Municipality.name)).all())
    comuna_ids = {c for p in programs for c in p.comuna_ids or []}
    comuna_names = dict(db.execute(
        select(Comuna.id, Comuna.name).where(Comuna.id.in_(comuna_ids))
    ).all()) if comuna_ids else {}
    today = today_colombia()
    out = []
    for p in programs:
        comunas = None
        if p.comuna_ids:
            comunas = [NamedId(id=c, name=comuna_names[c]) for c in p.comuna_ids if c in comuna_names]
        status, status_label = _status(p, today)
        out.append(OfferOut(
            id=p.id, name=p.name,
            support_types=[SupportTypeInfo(value=t, label=label(SUPPORT_TYPE_LABELS, t),
                                           description=SUPPORT_TYPE_DESCRIPTIONS.get(t, ""))
                           for t in p.support_types or []],
            amount_per_person_cop=p.amount_per_person_cop, slots=p.slots, slots_taken=taken.get(p.id, 0),
            budget_cop=p.budget_cop,
            municipalities=[NamedCode(code=c, name=muni_names.get(c, c)) for c in p.municipalities or []],
            comunas=comunas,
            coverage_label="Todo el municipio" if comunas is None else "Comunas: " + ", ".join(c.name for c in comunas),
            valid_from=p.valid_from, valid_to=p.valid_to, is_open=p.is_open,
            status=status, status_label=status_label,
        ))
    return out


def _check_agreement(db: Session, entity: Entity, data: OfferCreate) -> None:
    if entity.kind == "public" or entity.legal_route != "A":
        return
    agreements = db.scalars(select(Agreement).where(
        Agreement.private_entity_id == entity.id, Agreement.status == "active",
    )).all()
    covering = [
        a for a in agreements
        if data.municipality_code in (a.scope_municipalities or [])
        and data.support_type in (a.scope_support_types or [])
    ]
    if not covering:
        raise OfferError(422, "Su convenio no cubre ese municipio o ese tipo de apoyo. Revise el alcance del convenio.")
    if not any(a.valid_from <= data.valid_from and data.valid_to <= a.valid_to for a in covering):
        last = max(a.valid_to for a in covering)
        raise OfferError(422, f"Las fechas de la oferta deben estar dentro del convenio (vigente hasta el {_fmt_date(last)}).")


def create_offer(db: Session, user: AppUser, data: OfferCreate) -> OfferOut:
    entity = _entity(db, user)
    if data.support_type not in SUPPORT_TYPE_LABELS:
        raise OfferError(422, "Ese tipo de apoyo no existe. Usa uno de: " + ", ".join(SUPPORT_TYPE_LABELS) + ".")
    if db.get(Municipality, data.municipality_code) is None:
        raise OfferError(422, "Ese municipio no está en EmpatIA.")
    if data.valid_to < data.valid_from:
        raise OfferError(422, "La fecha final debe ser igual o posterior a la fecha de inicio.")
    if data.valid_to < today_colombia():
        raise OfferError(422, "La fecha final ya pasó. Elija una fecha futura.")

    comuna_ids = list(dict.fromkeys(data.comuna_ids or [])) or None
    if comuna_ids:
        found = set(db.scalars(select(Comuna.id).where(
            Comuna.id.in_(comuna_ids), Comuna.municipality_code == data.municipality_code,
        )))
        if len(found) != len(comuna_ids):
            raise OfferError(422, "Alguna comuna no existe o no pertenece al municipio elegido.")
    _check_agreement(db, entity, data)

    program = Program(
        entity_id=entity.id, name=data.name.strip(), funding_source=entity.name,
        budget_cop=data.budget_cop if data.budget_cop is not None else data.amount_per_person_cop * data.slots,
        support_types=[data.support_type], municipalities=[data.municipality_code], is_open=True,
        amount_per_person_cop=data.amount_per_person_cop, slots=data.slots, comuna_ids=comuna_ids,
        valid_from=data.valid_from, valid_to=data.valid_to,
    )
    db.add(program)
    db.flush()
    db.add(AuditLog(user_id=user.id, action="create_offer", table_name="program", record_id=str(program.id),
                    after={"name": program.name, "support_type": data.support_type, "slots": data.slots,
                           "amount_per_person_cop": data.amount_per_person_cop,
                           "municipality_code": data.municipality_code,
                           "comuna_ids": [str(c) for c in comuna_ids] if comuna_ids else None,
                           "valid_from": data.valid_from.isoformat(), "valid_to": data.valid_to.isoformat()}))
    db.flush()
    return _to_out(db, [program])[0]


def list_offers(db: Session, user: AppUser) -> list[OfferOut]:
    entity = _entity(db, user)
    programs = list(db.scalars(
        select(Program).where(Program.entity_id == entity.id)
        .order_by(Program.is_open.desc(), Program.valid_from.desc().nulls_last(), Program.name)
    ))
    return _to_out(db, programs)


def _own_program(db: Session, user: AppUser, offer_id: uuid.UUID) -> Program:
    entity = _entity(db, user)
    program = db.get(Program, offer_id)
    if program is None or program.entity_id != entity.id:
        raise OfferError(404, "La oferta no existe o no es de su entidad.")
    return program


def update_offer(db: Session, user: AppUser, offer_id: uuid.UUID, patch: OfferPatch) -> OfferOut:
    program = _own_program(db, user, offer_id)
    changes = patch.model_dump(exclude_unset=True)
    if not changes:
        raise OfferError(422, "No envió ningún cambio.")
    if changes.get("is_open") is None:
        changes.pop("is_open", None)
    before = {}
    if "slots" in changes and changes["slots"] is not None:
        taken = db.scalar(select(func.count()).select_from(Delivery).where(
            Delivery.program_id == program.id, Delivery.status != "cancelled"))
        if changes["slots"] < taken:
            raise OfferError(422, f"Ya hay {taken} entregas en esta oferta: los cupos no pueden ser menos.")
    if "valid_to" in changes and changes["valid_to"] is not None:
        if program.valid_from is not None and changes["valid_to"] < program.valid_from:
            raise OfferError(422, "La fecha final debe ser igual o posterior a la fecha de inicio.")
    for field, value in changes.items():
        if value is None:
            continue
        before[field] = getattr(program, field)
        setattr(program, field, value)
    db.add(AuditLog(user_id=user.id, action="update_offer", table_name="program", record_id=str(program.id),
                    before={k: (v.isoformat() if isinstance(v, date) else v) for k, v in before.items()},
                    after={k: (v.isoformat() if isinstance(v, date) else v)
                           for k, v in changes.items() if v is not None}))
    db.flush()
    return _to_out(db, [program])[0]


# --- Vista 2.9: sugerir beneficiarios ----------------------------------------------------------

_LOSS_SCORE = {"gt_20m": 40, "5m_20m": 30, "1m_5m": 20, "lt_1m": 10}


def _reason(row) -> str:
    rng = label(LOSS_RANGE_LABELS, row.estimated_loss_range).lower()
    if not rng.startswith("entre"):
        rng = f"de {rng}"
    losses = [label(LOSS_LABELS, x).lower() for x in row.losses or []]
    what = f" ({', '.join(losses)})" if losses else ""
    parts = [f"Declaró pérdidas {rng}{what} y no ha recibido apoyos"]
    if row.formality == "informal":
        parts.append("es comerciante informal")
    if row.comuna_gap >= 10:
        parts.append(f"su comuna tiene {row.comuna_gap} registrados sin apoyo")
    return "; ".join(parts) + "."


def suggestions(db: Session, user: AppUser, offer_id: uuid.UUID) -> SuggestionsOut:
    """Registrados sin ninguna entrega en el alcance de la oferta. Puntaje: pérdida declarada, número de
    pérdidas, informalidad y brecha de la comuna. Solo devuelve el documento enmascarado."""
    program = _own_program(db, user, offer_id)
    params: dict = {"munis": list(program.municipalities or [])}
    comuna_filter = ""
    if program.comuna_ids:
        comuna_filter = "AND pu.comuna_id = ANY(:comunas)"
        params["comunas"] = list(program.comuna_ids)
    rows = db.execute(text(f"""
        WITH cand AS (
            SELECT DISTINCT ON (pu.person_key) pu.person_key, pu.folio, pu.formality, pu.trade, pu.losses,
                   pu.estimated_loss_range, pu.comuna_id
            FROM productive_unit pu
            WHERE pu.municipality_code = ANY(:munis) {comuna_filter}
              AND NOT EXISTS (SELECT 1 FROM delivery d WHERE d.person_key = pu.person_key AND d.status <> 'cancelled')
            ORDER BY pu.person_key, pu.created_at
        ),
        gap AS (SELECT comuna_id, count(*) AS comuna_gap FROM cand GROUP BY comuna_id)
        SELECT cand.*, gap.comuna_gap, c.name AS comuna_name, p.doc_type, p.doc_last4
        FROM cand
        JOIN gap ON gap.comuna_id = cand.comuna_id
        JOIN comuna c ON c.id = cand.comuna_id
        JOIN person p ON p.person_key = cand.person_key
    """), params).all()

    scored = []
    for r in rows:
        score = (_LOSS_SCORE.get(r.estimated_loss_range, 0) + 5 * len(r.losses or [])
                 + (10 if r.formality == "informal" else 0) + min(r.comuna_gap, 20))
        scored.append((score, r))
    scored.sort(key=lambda x: (-x[0], x[1].folio))

    return SuggestionsOut(
        offer_id=program.id,
        total_candidates=len(scored),
        suggestions=[
            SuggestionOut(
                document_masked=crypto.mask(r.doc_type, r.doc_last4),
                comuna=NamedId(id=r.comuna_id, name=r.comuna_name),
                trade=label(TRADE_LABELS, r.trade), formality=label(FORMALITY_LABELS, r.formality),
                estimated_loss_range=label(LOSS_RANGE_LABELS, r.estimated_loss_range),
                losses=[label(LOSS_LABELS, x) for x in r.losses or []],
                registration_folio=r.folio, score=score, reason=_reason(r),
            )
            for score, r in scored[:SUGGESTION_LIMIT]
        ],
        note=SUGGESTION_NOTE,
    )
