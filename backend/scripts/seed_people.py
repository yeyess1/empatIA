"""Semilla de personas de la demo y datos sintéticos por lotes (idempotente, semilla fija).

Qué carga (todo con is_synthetic = true):
1. Personas de la demo (docs/producto/03-flujos-demo.md): María (2 entregas con folios fijos) y Luz Dary
   (auxilio de arriendo). Jorge NO se crea: se registra en vivo en el Flujo 2.
2. ~1.000 entregas sintéticas en Pereira, Manizales y Cali, cargadas **por la vía de lotes**
   (app.services.batches.create_batch + confirm_batch), cada entidad con su usuario demo. Incluye
   duplicados sembrados: ~2 % registrados con justificación y unos pocos excluidos (duplicados evitados).
3. Bóveda cifrada (identity_vault.identity) para todas las personas sembradas.
4. Unidades productivas (productive_unit) para ~60 % de las personas sintéticas (25 % formal / 75 % informal)
   y person.is_registered = true.

Idempotencia: cada lote usa una Idempotency-Key fija (`seed-people-v1:...`): si ya existe, create_batch lo
devuelve y confirm_batch no crea nada. Bóveda: ON CONFLICT DO NOTHING. Unidades productivas: solo para
personas que aún no tienen una. Los datos salen de Faker es_CO y random.Random con semilla fija.

Folios fijos de María (ENT-2026-004512 y ENT-2026-004987): sus entregas entran por lote (folio de la
secuencia) y luego se renombran con UPDATE; antes se verifica que ningún otro registro tenga ese folio.
Después se hace setval(ent_folio_seq, max(last_value, 4987)) para que la secuencia nunca vuelva a
generar esos números.

5. ~250 comerciantes registrados SIN ninguna entrega (Flujo 7: brecha registrados vs. apoyados), de 3 a 7
   por comuna en las 52 comunas: person (is_registered) + bóveda + unidad productiva, sin lote.

Cédulas sintéticas: rango 1099000001+ para quienes tienen entregas y 1099500001+ para los registrados sin
apoyo (no chocan con la demo 1088…/1053… ni con los tests 99000…).

Uso (desde backend/):  make seed-people   o   .venv/bin/python -m scripts.seed_people
Requiere `make seed` y `make seed-demo`. Usa DATABASE_URL_DIRECT (session pooler).
"""

from __future__ import annotations

import csv
import io
import random
import sys
import time
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta, timezone

from faker import Faker
from sqlalchemy import create_engine, func, select, text
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.orm import Session
from sqlalchemy.pool import NullPool

from app.core import crypto
from app.core.config import settings
from app.models import (
    AppUser, Batch, Comuna, Delivery, Entity, Person, ProductiveUnit, Program, VaultIdentity,
)
from app.services.batches import BatchError, RowDecision, confirm_batch, create_batch
from scripts.seed_demo import nit

SEED = 20260810
KEY_PREFIX = "seed-people-v1"
LAST_DELIVERY = date(2026, 12, 10)
FIRST_DELIVERY = date(2026, 8, 15)
SYNTHETIC_DOC_BASE = 1_099_000_000
# Comerciantes registrados que nunca recibieron apoyo (Flujo 7, brecha). Rango propio y semilla propia
# para no alterar la secuencia determinista de las personas con entregas.
UNSUPPORTED_DOC_BASE = 1_099_500_000
UNSUPPORTED_PER_COMUNA = {muni: (3, 7) for muni in ("66001", "17001", "76001")}
COLOMBIA_TZ = timezone(timedelta(hours=-5))
CONSENT_VERSION = "2026-08-v1"

PEREIRA, MANIZALES, CALI = "66001", "17001", "76001"
CITY_NAMES = {PEREIRA: "Pereira", MANIZALES: "Manizales", CALI: "Cali"}
NIT_PEREIRA, NIT_MANIZALES, NIT_CALI = "891480999-3", "890801999-9", "890399999-4"
NIT_FUND_EJEMPLO, NIT_FUND_Z = "900845123-9", "901276540-9"

PROG_CAPITAL = "Reactívate Pereira – Capital de trabajo"
PROG_KIT = "Kit humanitario de emergencia Pereira"
PROG_RENT = "Auxilio de arriendo Manizales"
PROG_REPAIR = "Cali Reactiva – Reparación de locales"
PROG_FE = "Fundación Ejemplo – Transferencia solidaria Pereira"
PROG_FZ = "Fundación Z – Apoyo económico a comerciantes"

# Personas por comuna (mínimo 13 para dejar margen sobre k >= 10 y el umbral interno de 12).
PEOPLE_PER_COMUNA = {PEREIRA: (16, 21), MANIZALES: (15, 19), CALI: (12, 14)}
KIT_COMUNAS = ("Cuba", "Ferrocarril", "Centro")  # oferta del kit (seed_demo.PROGRAM_OFFERS)

SUPPORT_LABEL = {
    "working_capital": "Capital de trabajo", "humanitarian_kit": "Kit humanitario", "rent": "Arriendo",
    "repair": "Reparación", "transfer": "Transferencia",
}
CELL_PREFIXES = ("300", "301", "302", "304", "305", "310", "311", "312", "313", "314", "315", "316",
                 "317", "318", "319", "320", "321", "322", "323", "350", "351")
TRADE_OTHER = ("Venta de lotería", "Artesanías", "Reparación de calzado", "Dulces y confites",
               "Accesorios para celular", "Flores")


# --- Personas de la demo -----------------------------------------------------------------------

@dataclass(frozen=True)
class DemoDelivery:
    folio: str
    entity_nit: str
    program: str
    support_type: str
    amount: int
    delivered_at: date
    receipt: str


@dataclass(frozen=True)
class DemoPerson:
    alias: str
    doc: str
    issue_date: date
    full_name: str
    phone: str
    address: str
    municipality: str
    comuna: str
    deliveries: tuple[DemoDelivery, ...]


MARIA = DemoPerson(
    "María", "1088000101", date(2005, 3, 14), "María Fernanda Ospina Restrepo", "3104567812",
    "Carrera 7 # 19-45, Centro, Pereira", PEREIRA, "Centro",
    (
        DemoDelivery("ENT-2026-004512", NIT_PEREIRA, PROG_CAPITAL, "working_capital", 1_000_000,
                     date(2026, 10, 20), "PEI-CT-004512"),
        DemoDelivery("ENT-2026-004987", NIT_FUND_Z, PROG_FZ, "transfer", 1_000_000,
                     date(2026, 11, 5), "FZ-AE-004987"),
    ),
)
LUZ_DARY = DemoPerson(
    "Luz Dary", "1053000303", date(1998, 11, 20), "Luz Dary Giraldo Castaño", "3127784530",
    "Calle 22 # 20-31, Cumanday, Manizales", MANIZALES, "Cumanday",
    (DemoDelivery("", NIT_MANIZALES, PROG_RENT, "rent", 357_000, date(2026, 10, 15), "MZL-ARR-000303"),),
)
DEMO_PEOPLE = (MARIA, LUZ_DARY)
JORGE_DOC = "1088000202"  # no se siembra (Flujo 2)


# --- Personas y filas sintéticas ---------------------------------------------------------------

@dataclass
class Synth:
    doc: str
    issue_date: date
    full_name: str
    phone: str
    address: str
    municipality: str
    comuna: str


@dataclass
class Row:
    person: Synth | DemoPerson
    support_type: str
    amount: int
    delivered_at: date
    receipt: str
    decision: str | None = None  # None (se espera ok) | "register" | "exclude"
    justification: str | None = None


@dataclass
class Load:
    key: str
    entity_nit: str
    program: str
    rows: list[Row] = field(default_factory=list)


def to_csv(rows: list[Row]) -> bytes:
    """CSV como lo exportaría una entidad (separador ;, fechas DD/MM/AAAA)."""
    out = io.StringIO()
    w = csv.writer(out, delimiter=";", lineterminator="\r\n")
    w.writerow(["Tipo documento", "Cédula", "Fecha expedición", "Tipo de apoyo", "Valor", "Fecha de entrega",
                "Municipio", "Zona", "Comuna", "Comprobante"])
    for r in rows:
        p = r.person
        w.writerow(["CC", p.doc, p.issue_date.strftime("%d/%m/%Y"), SUPPORT_LABEL[r.support_type],
                    f"{r.amount:,}".replace(",", "."), r.delivered_at.strftime("%d/%m/%Y"),
                    CITY_NAMES[p.municipality], "Urbana", p.comuna, r.receipt])
    return out.getvalue().encode("utf-8")


def rand_date(rng: random.Random, start: date, end: date) -> date:
    return start + timedelta(days=rng.randint(0, (end - start).days))


def make_people(fake: Faker, rng: random.Random, comunas: dict[str, list[str]],
                per_comuna: dict[str, tuple[int, int]] = PEOPLE_PER_COMUNA,
                doc_base: int = SYNTHETIC_DOC_BASE) -> list[Synth]:
    people: list[Synth] = []
    n = 0
    for muni in (PEREIRA, MANIZALES, CALI):
        lo, hi = per_comuna[muni]
        for comuna in comunas[muni]:
            for _ in range(rng.randint(lo, hi)):
                n += 1
                birth = rand_date(rng, date(1956, 1, 1), date(2006, 6, 30))
                issue = min(birth.replace(year=birth.year + 18, day=min(birth.day, 28))
                            + timedelta(days=rng.randint(0, 420)), date(2026, 7, 31))
                first = fake.first_name()
                if rng.random() < 0.45:
                    first = f"{first} {fake.first_name()}"
                people.append(Synth(
                    doc=str(doc_base + n), issue_date=issue,
                    full_name=f"{first} {fake.last_name()} {fake.last_name()}",
                    phone=rng.choice(CELL_PREFIXES) + f"{rng.randint(0, 9_999_999):07d}",
                    address=f"{fake.street_address()}, {comuna}, {CITY_NAMES[muni]}",
                    municipality=muni, comuna=comuna,
                ))
    return people


def plan_loads(rng: random.Random, people: list[Synth], programs: dict[str, Program]) -> list[Load]:
    def window(prog: str) -> tuple[date, date]:
        p = programs[prog]
        return max(p.valid_from or FIRST_DELIVERY, FIRST_DELIVERY), min(p.valid_to or LAST_DELIVERY, LAST_DELIVERY)

    def amount(prog: str) -> int:
        return int(programs[prog].amount_per_person_cop)

    def row(p: Synth, prog: str, support: str, prefix: str, seq: int, **kw) -> Row:
        return Row(p, support, amount(prog), rand_date(rng, *window(prog)), f"{prefix}-{seq:06d}", **kw)

    capital = Load(f"{KEY_PREFIX}:pereira-capital", NIT_PEREIRA, PROG_CAPITAL)
    kit = Load(f"{KEY_PREFIX}:pereira-kit", NIT_PEREIRA, PROG_KIT)
    fe = Load(f"{KEY_PREFIX}:fundacion-ejemplo", NIT_FUND_EJEMPLO, PROG_FE)
    fz = Load(f"{KEY_PREFIX}:fundacion-z", NIT_FUND_Z, PROG_FZ)
    rent = Load(f"{KEY_PREFIX}:manizales-arriendo", NIT_MANIZALES, PROG_RENT)
    repair = Load(f"{KEY_PREFIX}:cali-reparacion", NIT_CALI, PROG_REPAIR)

    pereira = [p for p in people if p.municipality == PEREIRA]
    fe_people: list[Synth] = []
    fz_candidates: list[Synth] = []
    for p in pereira:
        got = False
        if rng.random() < 0.80:
            capital.rows.append(row(p, PROG_CAPITAL, "working_capital", "PEI-CT", len(capital.rows) + 1))
            got = True
        if p.comuna in KIT_COMUNAS and rng.random() < 0.75:
            kit.rows.append(row(p, PROG_KIT, "humanitarian_kit", "PEI-KIT", len(kit.rows) + 1))
            got = True
        r = rng.random()
        if r < 0.32:
            fe.rows.append(row(p, PROG_FE, "transfer", "FE-TS", len(fe.rows) + 1))
            fe_people.append(p)
            got = True
        elif r < 0.52:
            fz_candidates.append(p)
            got = True
        if not got:
            capital.rows.append(row(p, PROG_CAPITAL, "working_capital", "PEI-CT", len(capital.rows) + 1))
    for p in fz_candidates:
        fz.rows.append(row(p, PROG_FZ, "transfer", "FZ-AE", len(fz.rows) + 1))
    # Duplicados entre entidades: la Fundación Z apoya a personas que ya recibieron transferencia de la
    # Fundación Ejemplo. 10 con justificación (complemento aprobado) y 4 excluidos (duplicados evitados).
    for i, p in enumerate(rng.sample(fe_people, 14)):
        if i < 10:
            fz.rows.append(row(p, PROG_FZ, "transfer", "FZ-AE", len(fz.rows) + 1, decision="register",
                               justification="Complemento aprobado por el comité del convenio 051-2026: "
                                             "perdió el puesto y la mercancía."))
        else:
            fz.rows.append(row(p, PROG_FZ, "transfer", "FZ-AE", len(fz.rows) + 1, decision="exclude"))
    rng.shuffle(fz.rows)

    # Manizales: auxilio de arriendo para todos; 8 reciben el segundo mes (duplicado justificado en el archivo).
    manizales = [p for p in people if p.municipality == MANIZALES]
    for p in manizales:
        rent.rows.append(row(p, PROG_RENT, "rent", "MZL-ARR", len(rent.rows) + 1))
    for p in rng.sample(manizales, 8):
        first = next(r for r in rent.rows if r.person is p)
        second = min(first.delivered_at + timedelta(days=30), LAST_DELIVERY)
        rent.rows.append(Row(p, "rent", first.amount, second, f"MZL-ARR-{len(rent.rows) + 1:06d}",
                             decision="register",
                             justification="Segundo mes de auxilio de arriendo aprobado por la Secretaría "
                                           "de Desarrollo Social."))

    # Cali: reparación de locales para todos; 2 segundos desembolsos justificados y 4 filas repetidas excluidas.
    cali = [p for p in people if p.municipality == CALI]
    for p in cali:
        repair.rows.append(row(p, PROG_REPAIR, "repair", "CALI-REP", len(repair.rows) + 1))
    for i, p in enumerate(rng.sample(cali, 6)):
        first = next(r for r in repair.rows if r.person is p)
        if i < 2:
            repair.rows.append(Row(p, "repair", first.amount, min(first.delivered_at + timedelta(days=12),
                                                                  LAST_DELIVERY),
                                   f"CALI-REP-{len(repair.rows) + 1:06d}", decision="register",
                                   justification="Segundo desembolso tras la visita técnica de verificación "
                                                 "de obra."))
        else:
            repair.rows.append(Row(p, "repair", first.amount, first.delivered_at, first.receipt,
                                   decision="exclude"))
    return [capital, kit, fe, fz, rent, repair]


def demo_loads() -> list[Load]:
    loads: dict[str, Load] = {}
    for person in DEMO_PEOPLE:
        for d in person.deliveries:
            key = f"{KEY_PREFIX}:demo:{d.entity_nit}"
            load = loads.setdefault(key, Load(key, d.entity_nit, d.program))
            load.rows.append(Row(person, d.support_type, d.amount, d.delivered_at, d.receipt))
    return list(loads.values())


# --- Carga -------------------------------------------------------------------------------------

def run_load(db: Session, load: Load, user: AppUser, entity: Entity, program: Program) -> dict[str, int]:
    batch, created = create_batch(db, user=user, entity=entity, program=program, content=to_csv(load.rows),
                                  idempotency_key=load.key, source="csv")
    stats = {"new": int(created), "rows": batch.total_rows, "errors": batch.error_rows,
             "duplicates": batch.duplicate_rows, "unexpected": 0}
    if batch.status != "confirmed":
        flagged = {r["row"] for r in batch.rows_preview if r["status"] == "duplicate"}
        decisions = []
        for i, r in enumerate(load.rows):
            row_no = i + 2  # fila 1 = encabezado
            if row_no not in flagged:
                if r.decision:
                    stats["unexpected"] += 1
                continue
            if r.decision is None:
                stats["unexpected"] += 1  # duplicado no previsto: confirm_batch lo excluye
            elif r.decision == "register":
                decisions.append(RowDecision(row_no, "register", r.justification))
            else:
                decisions.append(RowDecision(row_no, "exclude"))
        confirm_batch(db, batch, decisions, user, is_synthetic=True)
    db.commit()
    if batch.error_rows:
        errs = [(r["row"], r["errors"]) for r in batch.rows_preview if r["status"] == "error"][:3]
        print(f"  AVISO {load.key}: {batch.error_rows} filas con error, p. ej. {errs}")
    return stats


def fix_demo_folios(db: Session) -> None:
    """Renombra las entregas de María a sus folios fijos y adelanta la secuencia ENT."""
    pk = crypto.person_key("CC", MARIA.doc)
    entity_ids = dict(db.execute(select(Entity.nit, Entity.id)).all())
    for d in MARIA.deliveries:
        current = db.scalars(select(Delivery).where(
            Delivery.person_key == pk, Delivery.support_type == d.support_type,
            Delivery.entity_id == entity_ids[d.entity_nit])).one()
        if current.folio == d.folio:
            continue
        holder = db.scalar(select(Delivery.id).where(Delivery.folio == d.folio))
        if holder is not None:
            sys.exit(f"El folio {d.folio} ya lo usa otra entrega ({holder}). Revísalo antes de sembrar.")
        current.folio = d.folio
    max_fixed = max(int(d.folio.rsplit("-", 1)[1]) for d in MARIA.deliveries)
    db.execute(text("SELECT setval('ent_folio_seq', GREATEST((SELECT last_value FROM ent_folio_seq), :n))"),
               {"n": max_fixed})
    db.commit()


def seed_vault(db: Session, people: list[Synth | DemoPerson]) -> int:
    values = []
    for p in people:
        pk = crypto.person_key("CC", p.doc)
        enc = crypto.encrypt_identity({"full_name": p.full_name, "doc_type": "CC", "doc_number": p.doc,
                                       "phone": p.phone, "address": p.address}, pk)
        values.append({"person_key": pk, "ciphertext": enc.ciphertext, "nonce": enc.nonce,
                       "key_version": enc.key_version})
    existing_people = set(db.scalars(select(Person.person_key).where(
        Person.person_key.in_([v["person_key"] for v in values]))))
    values = [v for v in values if v["person_key"] in existing_people]  # solo quien entró por lote
    before = db.scalar(select(func.count()).select_from(VaultIdentity))
    for i in range(0, len(values), 500):
        db.execute(pg_insert(VaultIdentity).values(values[i:i + 500])
                   .on_conflict_do_nothing(index_elements=["person_key"]))
    db.commit()
    return db.scalar(select(func.count()).select_from(VaultIdentity)) - before


def build_unit(rng: random.Random, p: Synth, comuna_ids: dict[tuple[str, str], object],
               users: dict[str, AppUser]) -> dict:
    formal = rng.random() < 0.25
    trade = rng.choices(("food", "fruits", "juices", "phone_minutes", "clothing", "other"),
                        (30, 15, 15, 10, 15, 15))[0]
    losses = rng.sample(("stand", "merchandise", "customers", "tools"), rng.randint(1, 3))
    if rng.random() < 0.15:
        losses.append("displaced")
    origin = "field_agent" if rng.random() < 0.55 else "form"
    consent = datetime.combine(rand_date(rng, date(2026, 8, 20), date(2026, 11, 30)),
                               datetime.min.time(), COLOMBIA_TZ) + timedelta(minutes=rng.randint(420, 1080))
    return {
        "person_key": crypto.person_key("CC", p.doc),
        "formality": "formal" if formal else "informal",
        "trade": trade, "trade_other": rng.choice(TRADE_OTHER) if trade == "other" else None,
        "modality": "stationary" if formal else rng.choices(
            ("ambulant", "semi_stationary", "stationary"), (45, 30, 25))[0],
        "nit": nit(p.doc) if formal else None,
        "mercantile_registration": str(rng.randint(100_000, 999_999)) if formal else None,
        "business_address": p.address if formal else None,
        "municipality_code": p.municipality, "comuna_id": comuna_ids[(p.municipality, p.comuna)],
        "losses": losses,
        "estimated_loss_range": rng.choices(("lt_1m", "1m_5m", "5m_20m", "gt_20m"),
                                            (10, 40, 35, 15) if formal else (45, 40, 12, 3))[0],
        "origin": origin,
        "registered_by_user_id": users[p.municipality].id if origin == "field_agent" else None,
        "consent_at": consent, "consent_version": CONSENT_VERSION, "is_synthetic": True,
    }


def seed_units(db: Session, rng: random.Random, people: list[Synth], comuna_ids: dict[tuple[str, str], object],
               users: dict[str, AppUser], share: float = 0.60) -> int:
    chosen = [p for p in people if rng.random() < share]
    units = [build_unit(rng, p, comuna_ids, users) for p in chosen]
    already = set(db.scalars(select(ProductiveUnit.person_key).where(
        ProductiveUnit.person_key.in_([u["person_key"] for u in units]))))
    units = [u for u in units if u["person_key"] not in already]
    for i in range(0, len(units), 500):
        db.execute(pg_insert(ProductiveUnit).values(units[i:i + 500]))
    # Punto de referencia aleatorio (estable por persona) dentro del polígono de su comuna.
    db.execute(text("""
        UPDATE productive_unit pu
        SET reference_point = ST_GeometryN(ST_GeneratePoints(c.geom, 1, abs(hashtext(pu.person_key)) + 1), 1)
        FROM comuna c
        WHERE c.id = pu.comuna_id AND pu.reference_point IS NULL AND pu.is_synthetic
    """))
    db.execute(text("""
        UPDATE person p SET is_registered = true, updated_at = now()
        WHERE NOT p.is_registered AND EXISTS (SELECT 1 FROM productive_unit pu WHERE pu.person_key = p.person_key)
    """))
    db.commit()
    return len(units)


def seed_unsupported_people(db: Session, people: list[Synth]) -> int:
    """Crea en person (registrada, sin entregas) a los comerciantes que nunca recibieron apoyo (Flujo 7)."""
    rows = [{"person_key": crypto.person_key("CC", p.doc), "doc_type": "CC",
             "issue_date_hmac": crypto.issue_date_hmac(crypto.person_key("CC", p.doc), p.issue_date),
             "doc_last4": crypto.last4(p.doc), "municipality_code": p.municipality,
             "is_registered": True, "is_synthetic": True} for p in people]
    before = db.scalar(select(func.count()).select_from(Person))
    for i in range(0, len(rows), 500):
        db.execute(pg_insert(Person).values(rows[i:i + 500]).on_conflict_do_nothing(index_elements=["person_key"]))
    db.commit()
    return db.scalar(select(func.count()).select_from(Person)) - before


def summary(db: Session) -> None:
    q = lambda sql: db.execute(text(sql)).all()  # noqa: E731
    print("\nResumen")
    print(f"  personas: {db.scalar(text('SELECT count(*) FROM person'))} "
          f"(sintéticas {db.scalar(text('SELECT count(*) FROM person WHERE is_synthetic'))}, "
          f"registradas {db.scalar(text('SELECT count(*) FROM person WHERE is_registered'))})")
    print(f"  bóveda: {db.scalar(text('SELECT count(*) FROM identity_vault.identity'))} identidades cifradas")
    for name, n, total in q("""
        SELECT m.name, count(*), sum(d.amount_cop) FROM delivery d
        JOIN municipality m ON m.divipola_code = d.municipality_code
        WHERE d.status <> 'cancelled' GROUP BY m.name ORDER BY m.name"""):
        print(f"  entregas {name}: {n} (${total:,.0f})".replace(",", "."))
    small = q("""
        SELECT m.name, c.name, count(DISTINCT d.person_key) AS n FROM comuna c
        JOIN municipality m ON m.divipola_code = c.municipality_code
        LEFT JOIN delivery d ON d.comuna_id = c.id AND d.status <> 'cancelled'
        WHERE c.municipality_code IN ('66001', '17001', '76001')
        GROUP BY m.name, c.name HAVING count(DISTINCT d.person_key) < 12 ORDER BY n""")
    print(f"  comunas con < 12 personas con entregas: {len(small)} {small if small else ''}")
    for decision, n in q("SELECT decision, count(*) FROM duplicate_alert GROUP BY decision ORDER BY 1"):
        print(f"  alertas de duplicado {decision}: {n}")
    for formality, n in q("SELECT formality, count(*) FROM productive_unit GROUP BY 1 ORDER BY 1"):
        print(f"  unidades productivas {formality}: {n}")
    for name, with_d, without_d in q("""
        SELECT m.name,
               count(*) FILTER (WHERE EXISTS (SELECT 1 FROM delivery d WHERE d.person_key = p.person_key
                                              AND d.status <> 'cancelled')),
               count(*) FILTER (WHERE NOT EXISTS (SELECT 1 FROM delivery d WHERE d.person_key = p.person_key
                                                  AND d.status <> 'cancelled'))
        FROM person p JOIN municipality m ON m.divipola_code = p.municipality_code
        WHERE p.is_registered GROUP BY m.name ORDER BY m.name"""):
        print(f"  registrados {name}: {with_d} con entrega · {without_d} sin entrega")
    for folio, entity, amount in q("""
        SELECT d.folio, e.name, d.amount_cop FROM delivery d JOIN entity e ON e.id = d.entity_id
        WHERE d.folio IN ('ENT-2026-004512', 'ENT-2026-004987') ORDER BY d.folio"""):
        print(f"  María: {folio} {entity} ${amount:,}".replace(",", "."))


def main() -> None:
    started = time.monotonic()
    engine = create_engine(settings.database_url_direct, poolclass=NullPool)
    fake = Faker("es_CO")
    fake.seed_instance(SEED)
    rng = random.Random(SEED)

    with Session(engine, autoflush=False, expire_on_commit=False) as db:
        entities = {e.nit: e for e in db.scalars(select(Entity))}
        programs = {p.name: p for p in db.scalars(select(Program))}
        users: dict[str, AppUser] = {}
        for u in db.scalars(select(AppUser).where(AppUser.role == "entity_operator").order_by(AppUser.email)):
            users.setdefault(str(u.entity_id), u)
        needed_nits = (NIT_PEREIRA, NIT_MANIZALES, NIT_CALI, NIT_FUND_EJEMPLO, NIT_FUND_Z)
        missing = [n for n in needed_nits if n not in entities or str(entities[n].id) not in users]
        if missing or not {PROG_CAPITAL, PROG_KIT, PROG_RENT, PROG_REPAIR, PROG_FE, PROG_FZ} <= set(programs):
            sys.exit(f"Faltan entidades, usuarios o programas ({missing}): corre `make seed` y `make seed-demo`.")
        comunas: dict[str, list[str]] = {}
        comuna_ids: dict[tuple[str, str], object] = {}
        for c in db.scalars(select(Comuna).where(Comuna.municipality_code.in_(CITY_NAMES))
                            .order_by(Comuna.municipality_code, func.lpad(Comuna.code, 4, "0"))):
            comunas.setdefault(c.municipality_code, []).append(c.name)
            comuna_ids[(c.municipality_code, c.name)] = c.id

        people = make_people(fake, rng, comunas)
        loads = demo_loads() + plan_loads(rng, people, programs)

        print("Lotes")
        for load in loads:
            entity = entities[load.entity_nit]
            try:
                s = run_load(db, load, users[str(entity.id)], entity, programs[load.program])
            except BatchError as exc:
                db.rollback()
                sys.exit(f"Error en el lote {load.key}: {exc.message}")
            print(f"  {load.key}: {'creado' if s['new'] else 'ya existía'} · {s['rows']} filas · "
                  f"{s['duplicates']} duplicados · {s['errors']} errores"
                  + (f" · {s['unexpected']} duplicados no previstos" if s["unexpected"] else ""))
        fix_demo_folios(db)

        vault = seed_vault(db, [*DEMO_PEOPLE, *people])
        print(f"Bóveda: {vault} identidades nuevas")
        city_users = {PEREIRA: users[str(entities[NIT_PEREIRA].id)],
                      MANIZALES: users[str(entities[NIT_MANIZALES].id)], CALI: users[str(entities[NIT_CALI].id)]}
        units = seed_units(db, random.Random(SEED + 1), people, comuna_ids, city_users)
        print(f"Unidades productivas: {units} nuevas")

        fake_u = Faker("es_CO")
        fake_u.seed_instance(SEED + 2)
        rng_u = random.Random(SEED + 2)
        unsupported = make_people(fake_u, rng_u, comunas, UNSUPPORTED_PER_COMUNA, UNSUPPORTED_DOC_BASE)
        new_people = seed_unsupported_people(db, unsupported)
        new_vault = seed_vault(db, unsupported)
        new_units = seed_units(db, rng_u, unsupported, comuna_ids, city_users, share=1.0)
        print(f"Registrados sin apoyo: {len(unsupported)} planeados · {new_people} personas, "
              f"{new_vault} identidades y {new_units} unidades nuevas")
        summary(db)
    print(f"\nTiempo: {time.monotonic() - started:.1f} s")


if __name__ == "__main__":
    main()
