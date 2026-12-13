"""Lado ciudadano de las solicitudes de apoyo (Flujo 2 pasos 4-8, Vistas 1.3 y 1.4, chat Modo 1).

Reglas (02-solucion §Vista 1.3, §Vista 1.4 y §Chat asistido):
- Chat y formulario escriben sobre el mismo borrador en el servidor; cada campo guarda su origen.
- El servidor valida todo contra catálogos y la BD: el modelo solo propone valores.
- El borrador no guarda cédula, fecha ni celular. El celular llega solo en el envío y va a la bóveda.
- El envío lo hace únicamente POST /solicitudes (botón Enviar); no hay herramienta del chat para enviar.
- Al enviar: ¿está registrado?, ¿tiene una solicitud abierta del mismo tipo? (409), ¿ya recibió ese
  tipo? (informa al revisor, no decide). RUD: sin datos por ahora.
"""

import unicodedata
import uuid
from datetime import UTC, date, datetime, timedelta
from urllib.parse import quote

from sqlalchemy import any_, func, literal, select
from sqlalchemy.orm import Session

from app.core import crypto
from app.models import (
    AuditLog, Comuna, Draft, Entity, Municipality, Person, ProductiveUnit, Program, Request, RequestEvent,
)
from app.schemas.requests import (
    DraftFields, DraftLabels, DraftOut, DraftPatch, DraftProgramRef, DraftUnitRef, MissingField, NamedCode,
    NamedId, ProgramOffer, RequestCertificate, RequestStatusOut, RequestSubmit, Seal, SupportTypeInfo,
    TimelineEvent,
)
from app.services.citizen import CitizenError
from app.services.delivery_rules import today_colombia
from app.services.duplicates import find_previous_delivery
from app.services.labels import (
    LOSS_LABELS, MODALITY_LABELS, ORIGIN_LABELS, REQUEST_STATUS_LABELS, SUPPORT_TYPE_DESCRIPTIONS,
    SUPPORT_TYPE_LABELS, TRADE_LABELS, label,
)
from app.services.registration import RegistrationValidationError, _store_vault, normalize_phone

DRAFT_TTL = timedelta(days=7)
TOTAL_STEPS = 4
NARRATIVE_MAX = 1000
OPEN_STATUSES = ("received", "missing_evidence", "in_review", "info_pending")
TAKEN_SLOT_STATUSES = ("approved", "delivered")
SEAL_TEXT = "CONSTANCIA EMITIDA · VERIFICADO"

# Campos obligatorios del borrador, en orden, con su paso y lo que se le pregunta a la persona.
REQUIRED_FIELDS = (
    ("productive_unit_id", 1, "Elige tu negocio"),
    ("losses", 2, "Qué perdiste"),
    ("program_id", 2, "Elige el programa"),
    ("support_type", 2, "Qué apoyo necesitas"),
    ("narrative", 3, "Cuéntanos qué pasó"),
)

NOT_REGISTERED_MESSAGE = "Primero regístrate como comerciante para poder pedir un apoyo."
DRAFT_NOT_FOUND = "No encontramos ese borrador."
DRAFT_EXPIRED = "Este borrador venció (dura 7 días). Empieza la solicitud de nuevo."
REQUEST_NOT_FOUND = "No encontramos esa solicitud entre las tuyas."


def _err(loc: tuple, msg: str) -> dict:
    return {"type": "value_error", "loc": ("body", *loc), "msg": msg, "input": None}


def _norm(text: str) -> str:
    value = unicodedata.normalize("NFKD", text or "")
    return "".join(c for c in value if not unicodedata.combining(c)).strip().lower()


# --- Programas abiertos ----------------------------------------------------------------------


def _is_open(program: Program, today: date) -> bool:
    return bool(
        program.is_open
        and (program.valid_from is None or program.valid_from <= today)
        and (program.valid_to is None or program.valid_to >= today)
    )


def _taken_slots(db: Session, program_ids: list[uuid.UUID]) -> dict[uuid.UUID, int]:
    if not program_ids:
        return {}
    rows = db.execute(
        select(Request.program_id, func.count())
        .where(Request.program_id.in_(program_ids), Request.status.in_(TAKEN_SLOT_STATUSES))
        .group_by(Request.program_id)
    ).all()
    return dict(rows)


def _remaining(program: Program, taken: int) -> int | None:
    return None if program.slots is None else max(program.slots - taken, 0)


def resolve_municipality(db: Session, value: str) -> Municipality | None:
    """Acepta código DIVIPOLA o nombre («pereira», «Bogotá»…), sin importar tildes ni mayúsculas."""
    value = (value or "").strip()
    if not value:
        return None
    if value.isdigit():
        return db.get(Municipality, value)
    wanted = _norm(value)
    for muni in db.scalars(select(Municipality)):
        if _norm(muni.name) == wanted or _norm(muni.name).startswith(wanted):
            return muni
    return None


def open_programs(db: Session, *, municipio: str | None = None, tipo: str | None = None) -> list[ProgramOffer]:
    today = today_colombia()
    stmt = (
        select(Program, Entity)
        .join(Entity, Entity.id == Program.entity_id)
        .where(Program.is_open.is_(True))
        .where((Program.valid_from.is_(None)) | (Program.valid_from <= today))
        .where((Program.valid_to.is_(None)) | (Program.valid_to >= today))
        .order_by(Program.name)
    )
    if municipio:
        muni = resolve_municipality(db, municipio)
        if muni is None:
            names = ", ".join(db.scalars(select(Municipality.name).order_by(Municipality.name)))
            raise CitizenError(404, f"Ese municipio no está en EmpatIA. Elige uno de: {names}.")
        stmt = stmt.where(literal(muni.divipola_code) == any_(Program.municipalities))
    if tipo:
        if tipo not in SUPPORT_TYPE_LABELS:
            options = ", ".join(SUPPORT_TYPE_LABELS)
            raise CitizenError(422, f"Ese tipo de apoyo no existe. Usa uno de: {options}.")
        stmt = stmt.where(literal(tipo) == any_(Program.support_types))
    rows = db.execute(stmt).all()

    taken = _taken_slots(db, [p.id for p, _ in rows])
    muni_codes = {c for p, _ in rows for c in p.municipalities or []}
    comuna_ids = {c for p, _ in rows for c in p.comuna_ids or []}
    muni_names = dict(db.execute(
        select(Municipality.divipola_code, Municipality.name).where(Municipality.divipola_code.in_(muni_codes))
    ).all()) if muni_codes else {}
    comuna_names = dict(db.execute(
        select(Comuna.id, Comuna.name).where(Comuna.id.in_(comuna_ids))
    ).all()) if comuna_ids else {}

    out = []
    for program, entity in rows:
        comunas = None
        if program.comuna_ids:
            comunas = [NamedId(id=c, name=comuna_names[c]) for c in program.comuna_ids if c in comuna_names]
        out.append(ProgramOffer(
            id=program.id, name=program.name, entity=NamedId(id=entity.id, name=entity.name),
            support_types=[_support_info(t) for t in program.support_types or []],
            amount_per_person_cop=program.amount_per_person_cop, slots=program.slots,
            slots_remaining=_remaining(program, taken.get(program.id, 0)),
            municipalities=[NamedCode(code=c, name=muni_names.get(c, c)) for c in program.municipalities or []],
            comunas=comunas,
            coverage_label="Todo el municipio" if comunas is None else "Comunas: " + ", ".join(c.name for c in comunas),
            valid_from=program.valid_from, valid_to=program.valid_to,
        ))
    return out


def _support_info(code: str) -> SupportTypeInfo:
    return SupportTypeInfo(value=code, label=label(SUPPORT_TYPE_LABELS, code),
                           description=SUPPORT_TYPE_DESCRIPTIONS.get(code, ""))


# --- Borrador --------------------------------------------------------------------------------


def create_draft(db: Session, *, person_key: str, origin: str) -> DraftOut:
    draft = Draft(
        kind="request", person_key=person_key, fields={}, field_sources={}, current_step=1, origin=origin,
        expires_at=datetime.now(UTC) + DRAFT_TTL,
    )
    db.add(draft)
    db.flush()
    db.refresh(draft)
    return draft_out(db, draft)


def get_draft(db: Session, *, person_key: str, draft_id: uuid.UUID, for_update: bool = False) -> Draft:
    """Solo el dueño la ve (404 si no existe o es ajeno). Vencido → 410."""
    stmt = select(Draft).where(Draft.id == draft_id, Draft.person_key == person_key, Draft.kind == "request")
    if for_update:
        stmt = stmt.with_for_update()
    draft = db.scalars(stmt).first()
    if draft is None:
        raise CitizenError(404, DRAFT_NOT_FOUND)
    if draft.expires_at <= datetime.now(UTC):
        raise CitizenError(410, DRAFT_EXPIRED)
    return draft


def _own_unit(db: Session, person_key: str, unit_id) -> ProductiveUnit | None:
    try:
        uid = uuid.UUID(str(unit_id))
    except ValueError:
        return None
    unit = db.get(ProductiveUnit, uid)
    return unit if unit is not None and unit.person_key == person_key else None


def _program(db: Session, program_id) -> Program | None:
    try:
        return db.get(Program, uuid.UUID(str(program_id)))
    except ValueError:
        return None


def _validate(db: Session, person_key: str, fields: dict, changed: set[str], loc_prefix: tuple) -> list[dict]:
    """Valida el borrador fusionado. Los errores cruzados (programa ↔ negocio ↔ tipo) se reportan en
    el campo que se acaba de cambiar."""
    errors: list[dict] = []
    unit = program = None

    if fields.get("productive_unit_id") is not None:
        unit = _own_unit(db, person_key, fields["productive_unit_id"])
        if unit is None:
            errors.append(_err((*loc_prefix, "productive_unit_id"),
                               "Ese negocio no está entre tus registros. Elige uno de tus negocios."))

    if fields.get("program_id") is not None:
        program = _program(db, fields["program_id"])
        where = "program_id" if "program_id" in changed or "productive_unit_id" not in changed else "productive_unit_id"
        if program is None or not _is_open(program, today_colombia()):
            errors.append(_err((*loc_prefix, "program_id"), "Ese programa no está abierto. Elige uno de la lista."))
            program = None
        elif _remaining(program, _taken_slots(db, [program.id]).get(program.id, 0)) == 0:
            errors.append(_err((*loc_prefix, "program_id"), "Este programa ya no tiene cupos. Elige otro."))
            program = None
        elif unit is not None:
            covers_muni = unit.municipality_code in (program.municipalities or [])
            covers_comuna = not program.comuna_ids or unit.comuna_id in program.comuna_ids
            if not (covers_muni and covers_comuna):
                errors.append(_err((*loc_prefix, where),
                                   "Este programa no cubre la comuna de tu negocio. Elige otro programa."))

    if fields.get("support_type") is not None:
        code = fields["support_type"]
        if code not in SUPPORT_TYPE_LABELS:
            errors.append(_err((*loc_prefix, "support_type"), "Ese tipo de apoyo no existe. Elige una opción."))
        elif program is not None and code not in (program.support_types or []):
            offered = ", ".join(label(SUPPORT_TYPE_LABELS, t) for t in program.support_types or [])
            where = "support_type" if "support_type" in changed or "program_id" not in changed else "program_id"
            errors.append(_err((*loc_prefix, where), f"Este programa no ofrece ese apoyo. Ofrece: {offered}."))

    if "losses" in fields and fields["losses"] is not None and not fields["losses"]:
        errors.append(_err((*loc_prefix, "losses"), "Elige al menos una opción de lo que perdiste."))

    narrative = fields.get("narrative")
    if narrative is not None:
        if not narrative.strip():
            errors.append(_err((*loc_prefix, "narrative"), "Cuéntanos con tus palabras qué pasó."))
        elif len(narrative) > NARRATIVE_MAX:
            errors.append(_err((*loc_prefix, "narrative"),
                               f"El relato puede tener máximo 1.000 caracteres (tiene {len(narrative)})."))
    return errors


def update_draft(db: Session, *, person_key: str, draft_id: uuid.UUID, patch: DraftPatch) -> DraftOut:
    draft = get_draft(db, person_key=person_key, draft_id=draft_id, for_update=True)
    given = patch.fields.model_dump(mode="json", include=patch.fields.model_fields_set)
    if "narrative" in given and given["narrative"] is not None:
        given["narrative"] = given["narrative"].strip()
    if "losses" in given and given["losses"] is not None:
        given["losses"] = list(dict.fromkeys(given["losses"]))

    fields = {**(draft.fields or {}), **given}
    sources = dict(draft.field_sources or {})
    for name, value in given.items():
        if value is None:
            fields.pop(name, None)
            sources.pop(name, None)
        else:
            sources[name] = patch.source

    errors = _validate(db, person_key, fields, set(given), ("fields",))
    if errors:
        raise RegistrationValidationError(errors)

    # Comodidades (Vista 1.3): lo perdido se precarga con el registro; si el programa ofrece un
    # solo tipo de apoyo, queda elegido.
    if given.get("productive_unit_id") and "losses" not in fields:
        unit = _own_unit(db, person_key, fields["productive_unit_id"])
        if unit is not None and unit.losses:
            fields["losses"], sources["losses"] = list(unit.losses), patch.source
    if given.get("program_id") and "support_type" not in fields:
        program = _program(db, fields["program_id"])
        if program is not None and len(program.support_types or []) == 1:
            fields["support_type"], sources["support_type"] = program.support_types[0], patch.source

    draft.fields, draft.field_sources = fields, sources
    if patch.current_step is not None:
        draft.current_step = patch.current_step
    draft.updated_at = func.now()
    db.flush()
    db.refresh(draft)
    return draft_out(db, draft)


def _missing(fields: dict) -> list[MissingField]:
    return [MissingField(field=f, step=s, label=lbl) for f, s, lbl in REQUIRED_FIELDS if not fields.get(f)]


def draft_out(db: Session, draft: Draft) -> DraftOut:
    fields = draft.fields or {}
    labels = DraftLabels()
    if fields.get("productive_unit_id"):
        unit = _own_unit(db, draft.person_key, fields["productive_unit_id"])
        if unit is not None:
            comuna = db.get(Comuna, unit.comuna_id)
            muni = db.get(Municipality, unit.municipality_code)
            trade = unit.trade_other if unit.trade == "other" and unit.trade_other else label(TRADE_LABELS, unit.trade)
            labels.productive_unit = DraftUnitRef(
                id=unit.id, folio=unit.folio, trade_label=trade,
                modality_label=label(MODALITY_LABELS, unit.modality) if unit.modality else None,
                municipality=muni.name if muni else unit.municipality_code, comuna=comuna.name if comuna else "",
            )
    if fields.get("program_id"):
        program = _program(db, fields["program_id"])
        if program is not None:
            entity = db.get(Entity, program.entity_id)
            labels.program = DraftProgramRef(id=program.id, name=program.name, entity_name=entity.name,
                                             amount_per_person_cop=program.amount_per_person_cop)
    if fields.get("support_type"):
        labels.support_type = label(SUPPORT_TYPE_LABELS, fields["support_type"])
    if fields.get("losses"):
        labels.losses = [label(LOSS_LABELS, x) for x in fields["losses"]]

    missing = _missing(fields)
    suggested = missing[0].step if missing else TOTAL_STEPS
    return DraftOut(
        id=draft.id, kind=draft.kind, origin=draft.origin, fields=fields,
        field_sources=draft.field_sources or {}, labels=labels, missing_fields=missing, complete=not missing,
        current_step=draft.current_step or 1, suggested_step=suggested, total_steps=TOTAL_STEPS,
        progress_label=f"{suggested} de {TOTAL_STEPS}", expires_at=draft.expires_at, updated_at=draft.updated_at,
    )


# --- Envío -----------------------------------------------------------------------------------


def _open_same_type(db: Session, person_key: str, support_type: str) -> Request | None:
    return db.scalars(
        select(Request)
        .where(Request.person_key == person_key, Request.support_type == support_type,
               Request.status.in_(OPEN_STATUSES))
        .order_by(Request.created_at.desc())
        .limit(1)
    ).first()


def submit(db: Session, *, person_key: str, body: RequestSubmit) -> RequestCertificate:
    """Crea la solicitud desde un borrador completo. No hace commit (lo hace el router)."""
    person = db.get(Person, person_key, with_for_update=True)  # serializa envíos simultáneos
    has_unit = person is not None and db.scalar(
        select(func.count()).select_from(ProductiveUnit).where(ProductiveUnit.person_key == person_key)
    )
    if person is None or not (person.is_registered and has_unit):
        raise CitizenError(409, NOT_REGISTERED_MESSAGE)

    draft = get_draft(db, person_key=person_key, draft_id=body.draft_id, for_update=True)
    fields = dict(draft.fields or {})

    errors = []
    phone = normalize_phone(body.phone)
    if phone is None:
        errors.append(_err(("phone",), "Escribe un celular de 10 dígitos que empiece por 3."))
    if not body.consent.accepted:
        errors.append(_err(("consent", "accepted"),
                           "Para enviar tu solicitud debes autorizar el tratamiento de tus datos."))
    missing = _missing(fields)
    if missing:
        names = ", ".join(m.label.lower() for m in missing)
        errors.append(_err(("draft_id",), f"Tu solicitud está incompleta. Falta: {names}."))
    else:
        errors += _validate(db, person_key, fields, set(), ("draft", "fields"))
    if errors:
        raise RegistrationValidationError(errors)

    support_type = fields["support_type"]
    already_open = _open_same_type(db, person_key, support_type)
    if already_open is not None:
        raise CitizenError(
            409,
            f"Ya tienes una solicitud abierta de {label(SUPPORT_TYPE_LABELS, support_type)}: "
            f"{already_open.folio}. Puedes seguirla con ese folio.",
        )

    _store_vault(db, person_key, {"phone": phone})

    sources = draft.field_sources or {}
    channel = "chat" if "chat" in sources.values() else "form"
    program = _program(db, fields["program_id"])
    entity = db.get(Entity, program.entity_id)
    auto_checks = {
        "registered": True,
        "previous_same_type": find_previous_delivery(db, person_key, support_type) is not None,
        "open_same_type": False,  # si hubiera una, el envío se rechaza arriba con 409
        "rud": None,
        "rud_note": "Sin datos RUD",
    }
    request = Request(
        person_key=person_key, productive_unit_id=uuid.UUID(fields["productive_unit_id"]), program_id=program.id,
        support_type=support_type, narrative=fields["narrative"], channel=channel,
        form_fields={"losses": fields.get("losses", []), "field_sources": sources, "draft_origin": draft.origin,
                     **({"chat_conversation_id": str(body.chat_conversation_id)} if body.chat_conversation_id else {}),
                     **({"desired_benefit": body.desired_benefit} if body.desired_benefit else {})},
        status="received", auto_checks=auto_checks, consent_at=func.now(),
        consent_version=body.consent.version.strip(), is_synthetic=False,
    )
    db.add(request)
    db.flush()
    db.refresh(request)
    db.add(RequestEvent(request_id=request.id, status="received",
                        note=f"Solicitud recibida por {label(ORIGIN_LABELS, channel).lower()}"))
    db.add(AuditLog(
        action="submit_request", table_name="request", record_id=request.folio,
        after={"channel": channel, "support_type": support_type, "program_id": str(program.id),
               "auto_checks": auto_checks, "phone_updated": True},
    ))
    db.delete(draft)
    db.flush()

    type_label = label(SUPPORT_TYPE_LABELS, support_type)
    share = (f"Mi solicitud en EmpatIA: {request.folio} · {type_label} · {entity.name}. "
             "Consulta el estado con tu cédula o con este folio.")
    return RequestCertificate(
        folio=request.folio, masked=crypto.mask(person.doc_type, person.doc_last4),
        support_type=support_type, support_type_label=type_label,
        program=NamedId(id=program.id, name=program.name), entity_name=entity.name,
        created_at=request.created_at, status=request.status,
        status_label=label(REQUEST_STATUS_LABELS, request.status),
        channel=channel, channel_label=label(ORIGIN_LABELS, channel), seal=Seal(text=SEAL_TEXT),
        next_steps=[
            f"{entity.name} revisa tu solicitud (hasta 10 días hábiles).",
            "Te avisamos al celular que nos diste.",
            "Consulta el estado con tu cédula o con este folio.",
        ],
        share_text=share, whatsapp_url="https://wa.me/?text=" + quote(share),
    )


# --- Estado ----------------------------------------------------------------------------------


def request_status(db: Session, *, person_key: str, folio: str) -> RequestStatusOut:
    request = db.scalars(
        select(Request).where(Request.folio == folio.strip().upper(), Request.person_key == person_key)
    ).first()
    if request is None:
        raise CitizenError(404, REQUEST_NOT_FOUND)
    program = db.get(Program, request.program_id) if request.program_id else None
    entity = db.get(Entity, program.entity_id) if program else None
    events = db.scalars(
        select(RequestEvent).where(RequestEvent.request_id == request.id).order_by(RequestEvent.at, RequestEvent.id)
    ).all()
    return RequestStatusOut(
        folio=request.folio, support_type=request.support_type,
        support_type_label=label(SUPPORT_TYPE_LABELS, request.support_type),
        program=NamedId(id=program.id, name=program.name) if program else None,
        entity_name=entity.name if entity else None,
        status=request.status, status_label=label(REQUEST_STATUS_LABELS, request.status),
        created_at=request.created_at,
        timeline=[TimelineEvent(status=e.status, status_label=label(REQUEST_STATUS_LABELS, e.status),
                                note=e.note, at=e.at) for e in events],
    )
