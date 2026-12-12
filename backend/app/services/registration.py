"""Registro único del comerciante (Vista 1.5, Flujo 2 pasos 3-3b), catálogos y municipios.

Reglas (02-solucion §Vista 1.5 y §Privacidad):
- Una persona (person_key = HMAC del documento) puede tener varias unidades productivas.
- Persona nueva → person (is_registered, issue_date_hmac, últimos 4) + bóveda cifrada.
- Persona existente sin fecha (la creó una entrega) → se completa la fecha y la bóveda.
- Persona existente con otra fecha → 409 genérico (no revela nada) y cuenta como intento fallido
  en el mismo límite de /consulta (5 por red en 15 min).
- Persona registrada con la misma fecha → nueva unidad productiva y bóveda actualizada.
- audit_log sin datos personales en claro.
"""

import hmac
import json
import re
from datetime import date

from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.orm import Session

from app.core import crypto
from app.models import AppUser, AuditLog, Comuna, Municipality, Person, ProductiveUnit, VaultIdentity
from app.schemas.registration import (
    BusinessSummary, CatalogItem, CatalogsOut, ComunaOut, ComunaRef, MunicipalityOut, NamedRef,
    RegistrationCertificate, RegistrationIn,
)
from app.services.citizen import CitizenError, check_rate_limit, record_failure
from app.services.labels import (
    DOC_TYPE_LABELS, FORMALITY_LABELS, LOSS_LABELS, LOSS_RANGE_LABELS, MODALITY_LABELS, ORIGIN_LABELS,
    SUPPORT_TYPE_LABELS, TRADE_LABELS, label,
)

CONSENT_VERSION = "registro-v1"
CONFLICT_MESSAGE = "No pudimos completar el registro con esos datos. Acércate a un punto de atención."
NOT_FOUND_MESSAGE = "No encontramos ese registro entre tus negocios."
AGENT_ROLES = ("entity_operator", "entity_admin", "platform_admin")


class RegistrationValidationError(Exception):
    """Errores de validación con la forma de FastAPI (el router responde 422)."""

    def __init__(self, errors: list[dict]):
        super().__init__(errors)
        self.errors = errors


def _err(loc: tuple[str, ...], msg: str) -> dict:
    return {"type": "value_error", "loc": ("body", *loc), "msg": msg, "input": None}


# --- Catálogos y municipios -----------------------------------------------------------------


def _items(catalog: dict[str, str]) -> list[CatalogItem]:
    return [CatalogItem(value=k, label=v) for k, v in catalog.items()]


def catalogs() -> CatalogsOut:
    return CatalogsOut(
        trades=_items(TRADE_LABELS),
        modalities=_items(MODALITY_LABELS),
        losses=_items(LOSS_LABELS),
        loss_ranges=_items(LOSS_RANGE_LABELS),
        formalities=_items(FORMALITY_LABELS),
        doc_types=_items(DOC_TYPE_LABELS),
        support_types=_items(SUPPORT_TYPE_LABELS),
        consent_version=CONSENT_VERSION,
    )


def municipalities(db: Session, with_geometry: bool = False) -> list[MunicipalityOut]:
    munis = db.scalars(select(Municipality).order_by(Municipality.name)).all()
    cols = [Comuna.id, Comuna.municipality_code, Comuna.code, Comuna.name]
    if with_geometry:
        cols += [
            func.ST_X(Comuna.centroid), func.ST_Y(Comuna.centroid),
            func.ST_AsGeoJSON(Comuna.geom, 6),
        ]
    rows = db.execute(select(*cols).order_by(Comuna.municipality_code, Comuna.code)).all()
    by_muni: dict[str, list[ComunaOut]] = {}
    for row in rows:
        extra = {}
        if with_geometry:
            extra = {"centroid": [round(row[4], 6), round(row[5], 6)], "geometry": json.loads(row[6])}
        by_muni.setdefault(row[1], []).append(ComunaOut(id=row[0], code=row[2], name=row[3], **extra))
    return [
        MunicipalityOut(code=m.divipola_code, name=m.name, department_name=m.department_name,
                        comunas=by_muni.get(m.divipola_code, []))
        for m in munis
    ]


# --- Validación ------------------------------------------------------------------------------


def normalize_phone(raw: str) -> str | None:
    """Celular colombiano: 10 dígitos que empiezan por 3 (acepta +57, espacios y guiones)."""
    digits = re.sub(r"\D", "", raw or "")
    if len(digits) == 12 and digits.startswith("57"):
        digits = digits[2:]
    return digits if len(digits) == 10 and digits.startswith("3") else None


def _clean(text: str | None) -> str | None:
    value = re.sub(r"\s+", " ", text or "").strip()
    return value or None


def validate(db: Session, body: RegistrationIn) -> dict:
    """Valida reglas que cruzan campos y la BD. Devuelve los valores normalizados o lanza 422."""
    errors: list[dict] = []
    ident, biz, loc = body.identity, body.business, body.location

    doc_number = None
    try:
        doc_number = crypto.normalize_doc(ident.doc_type, ident.doc_number)
    except ValueError:
        errors.append(_err(("identity", "doc_number"), "El número de documento no es válido."))
    if ident.issue_date > date.today():
        errors.append(_err(("identity", "issue_date"), "La fecha de expedición no puede ser futura."))
    full_name = _clean(ident.full_name)
    if not full_name or not re.search(r"[^\W\d_]", full_name) or len(full_name) < 3:
        errors.append(_err(("identity", "full_name"), "Escribe tu nombre completo."))
    phone = normalize_phone(ident.phone)
    if phone is None:
        errors.append(_err(("identity", "phone"), "Escribe un celular de 10 dígitos que empiece por 3."))

    trade_other = _clean(biz.trade_other) if biz.trade == "other" else None
    if biz.trade == "other" and not trade_other:
        errors.append(_err(("business", "trade_other"), "Cuéntanos cuál es tu oficio."))
    nit = _clean(biz.nit)
    registration = _clean(biz.mercantile_registration)
    address = _clean(biz.business_address)
    if biz.formality == "informal":
        if biz.modality is None:
            errors.append(_err(("business", "modality"),
                               "Elige si eres ambulante, estacionario o semiestacionario."))
        nit = registration = address = None  # el informal no tiene NIT ni matrícula
    else:
        if not nit:
            errors.append(_err(("business", "nit"), "El NIT o RUT es obligatorio para negocios formales."))
        if not registration:
            errors.append(_err(("business", "mercantile_registration"),
                               "La matrícula mercantil es obligatoria para negocios formales."))
        if not address:
            errors.append(_err(("business", "business_address"),
                               "La dirección del local es obligatoria para negocios formales."))

    municipality = db.get(Municipality, loc.municipality_code)
    comuna = None
    if municipality is None:
        names = ", ".join(db.scalars(select(Municipality.name).order_by(Municipality.name)))
        errors.append(_err(("location", "municipality_code"),
                           f"Ese municipio no está en EmpatIA. Elige uno de: {names}."))
    else:
        comuna = db.get(Comuna, loc.comuna_id)
        if comuna is None or comuna.municipality_code != municipality.divipola_code:
            errors.append(_err(("location", "comuna_id"), f"Elige una comuna de {municipality.name}."))
            comuna = None

    if not body.consent.accepted:
        errors.append(_err(("consent", "accepted"),
                           "Para registrarte debes autorizar el tratamiento de tus datos."))

    if errors:
        raise RegistrationValidationError(errors)
    return {
        "doc_number": doc_number, "full_name": full_name, "phone": phone, "trade_other": trade_other,
        "nit": nit, "mercantile_registration": registration, "business_address": address,
        "municipality": municipality, "comuna": comuna,
        "losses": list(dict.fromkeys(body.impact.losses)),
    }


# --- Registro --------------------------------------------------------------------------------


def _store_vault(db: Session, key: str, identity: dict) -> None:
    """Crea o actualiza la bóveda conservando lo que ya tenía (p. ej. la dirección)."""
    vault = db.get(VaultIdentity, key, with_for_update=True)
    merged = dict(identity)
    if vault is not None:
        try:
            previous = crypto.decrypt_identity(vault.ciphertext, vault.nonce, key, vault.key_version)
            merged = {**previous, **identity}
        except crypto.CryptoError:
            pass  # bóveda ilegible (llave rotada o dañada): se reemplaza con los datos nuevos
    enc = crypto.encrypt_identity(merged, key)
    if vault is None:
        db.add(VaultIdentity(person_key=key, ciphertext=enc.ciphertext, nonce=enc.nonce,
                             key_version=enc.key_version))
    else:
        vault.ciphertext, vault.nonce, vault.key_version = enc.ciphertext, enc.nonce, enc.key_version


def register(
    db: Session, body: RegistrationIn, *, ip: str, agent: AppUser | None
) -> tuple[ProductiveUnit, Person]:
    """Crea la unidad productiva (y la persona si hace falta). No hace commit.

    En el caso 409 el intento fallido queda agregado a la sesión: el llamador debe hacer commit
    también en ese caso (como en /consulta).
    """
    if agent is not None and agent.role not in AGENT_ROLES:
        raise CitizenError(403, "Tu rol no permite registrar comerciantes.")
    fingerprint = check_rate_limit(db, ip)
    values = validate(db, body)

    ident = body.identity
    doc_type = ident.doc_type
    key = crypto.person_key(doc_type, values["doc_number"])
    date_hmac = crypto.issue_date_hmac(key, ident.issue_date)
    municipality, comuna = values["municipality"], values["comuna"]

    # Alta idempotente frente a registros simultáneos de la misma persona.
    created = db.execute(
        pg_insert(Person)
        .values(person_key=key, doc_type=doc_type, issue_date_hmac=date_hmac,
                doc_last4=crypto.last4(values["doc_number"]), municipality_code=municipality.divipola_code,
                is_registered=True, is_synthetic=False)
        .on_conflict_do_nothing(index_elements=[Person.person_key])
        .returning(Person.person_key)
    ).first() is not None
    person = db.get(Person, key, with_for_update=True, populate_existing=True)

    completed_date = False
    if not created:
        if person.issue_date_hmac is None:
            person.issue_date_hmac = date_hmac
            completed_date = True
        elif not hmac.compare_digest(person.issue_date_hmac, date_hmac):
            record_failure(db, fingerprint)
            raise CitizenError(409, CONFLICT_MESSAGE)
        person.is_registered = True
        if person.municipality_code is None:
            person.municipality_code = municipality.divipola_code

    _store_vault(db, key, {
        "full_name": values["full_name"], "doc_type": doc_type, "doc_number": values["doc_number"],
        "phone": values["phone"],
    })

    biz = body.business
    origin = "field_agent" if agent is not None else body.origin
    unit = ProductiveUnit(
        person_key=key, formality=biz.formality, trade=biz.trade, trade_other=values["trade_other"],
        modality=biz.modality, nit=values["nit"], mercantile_registration=values["mercantile_registration"],
        business_address=values["business_address"], municipality_code=municipality.divipola_code,
        comuna_id=comuna.id, losses=values["losses"], estimated_loss_range=body.impact.estimated_loss_range,
        origin=origin, registered_by_user_id=agent.id if agent is not None else None,
        consent_at=func.now(), consent_version=body.consent.version.strip(), is_synthetic=False,
    )
    db.add(unit)
    db.flush()
    db.refresh(unit)
    db.add(AuditLog(
        user_id=agent.id if agent is not None else None, action="register_merchant",
        table_name="productive_unit", record_id=unit.folio,
        after={
            "origin": origin, "formality": unit.formality, "trade": unit.trade,
            "municipality_code": unit.municipality_code, "comuna_id": str(unit.comuna_id),
            "new_person": created, "completed_issue_date": completed_date,
        },
    ))
    db.flush()
    return unit, person


# --- Constancia ------------------------------------------------------------------------------


def certificate(db: Session, unit: ProductiveUnit, person: Person) -> RegistrationCertificate:
    municipality = db.get(Municipality, unit.municipality_code)
    comuna = db.get(Comuna, unit.comuna_id)
    trade_label = unit.trade_other if unit.trade == "other" and unit.trade_other else label(TRADE_LABELS, unit.trade)
    return RegistrationCertificate(
        folio=unit.folio,
        masked=crypto.mask(person.doc_type, person.doc_last4),
        municipality=NamedRef(code=municipality.divipola_code, name=municipality.name),
        comuna=ComunaRef(id=comuna.id, name=comuna.name),
        business=BusinessSummary(
            formality=unit.formality, formality_label=label(FORMALITY_LABELS, unit.formality),
            trade=unit.trade, trade_label=trade_label,
            modality=unit.modality,
            modality_label=label(MODALITY_LABELS, unit.modality) if unit.modality else None,
            losses=list(unit.losses or []),
            losses_labels=[label(LOSS_LABELS, x) for x in unit.losses or []],
            estimated_loss_range=unit.estimated_loss_range,
            estimated_loss_range_label=label(LOSS_RANGE_LABELS, unit.estimated_loss_range),
        ),
        origin=unit.origin,
        origin_label=label(ORIGIN_LABELS, unit.origin),
        consent_version=unit.consent_version,
        created_at=unit.created_at,
    )


def own_certificate(db: Session, *, person_key: str, folio: str) -> RegistrationCertificate:
    unit = db.scalars(
        select(ProductiveUnit).where(
            ProductiveUnit.folio == folio.strip().upper(), ProductiveUnit.person_key == person_key
        )
    ).first()
    person = db.get(Person, person_key) if unit is not None else None
    if unit is None or person is None:
        raise CitizenError(404, NOT_FOUND_MESSAGE)
    return certificate(db, unit, person)

