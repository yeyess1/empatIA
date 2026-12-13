"""La semilla de personas está cargada (BD real del .env, `make seed-people`): solo lectura."""

from sqlalchemy import exists, func, select

from app.core import crypto
from app.db.session import SessionLocal
from app.models import Comuna, Delivery, Entity, Person, ProductiveUnit, VaultIdentity

MARIA = ("1088000101", "2005-03-14")
JORGE = "1088000202"


def test_maria_has_two_deliveries_with_fixed_folios():
    pk = crypto.person_key("CC", MARIA[0])
    with SessionLocal() as db:
        person = db.get(Person, pk)
        rows = db.execute(
            select(Delivery.folio, Entity.name, Delivery.amount_cop, Delivery.status)
            .join(Entity, Entity.id == Delivery.entity_id)
            .where(Delivery.person_key == pk).order_by(Delivery.folio)
        ).all()
        vault = db.get(VaultIdentity, pk)
    assert person is not None and person.is_synthetic and person.doc_last4 == "0101"
    assert person.issue_date_hmac == crypto.issue_date_hmac(pk, MARIA[1])
    assert [tuple(r) for r in rows] == [
        ("ENT-2026-004512", "Alcaldía de Pereira", 1_000_000, "active"),
        ("ENT-2026-004987", "Fundación Z", 1_000_000, "active"),
    ]
    assert crypto.decrypt_identity(vault.ciphertext, vault.nonce, pk)["doc_number"] == MARIA[0]


def test_jorge_is_not_seeded():
    with SessionLocal() as db:
        assert db.get(Person, crypto.person_key("CC", JORGE)) is None


def test_every_seeded_comuna_reaches_k_anonymity():
    with SessionLocal() as db:
        counts = db.execute(
            select(Comuna.municipality_code, Comuna.name, func.count(func.distinct(Delivery.person_key)))
            .outerjoin(Delivery, (Delivery.comuna_id == Comuna.id) & (Delivery.status != "cancelled"))
            .where(Comuna.municipality_code.in_(("66001", "17001", "76001")))
            .group_by(Comuna.municipality_code, Comuna.name)
        ).all()
    assert len(counts) == 52
    assert [c for c in counts if c[2] < 10] == []


def test_registered_without_deliveries_in_every_comuna():
    with SessionLocal() as db:
        counts = db.execute(
            select(Comuna.id, func.count(ProductiveUnit.id))
            .outerjoin(ProductiveUnit, (ProductiveUnit.comuna_id == Comuna.id) & ~exists().where(
                Delivery.person_key == ProductiveUnit.person_key))
            .where(Comuna.municipality_code.in_(("66001", "17001", "76001")))
            .group_by(Comuna.id)
        ).all()
        gap = db.scalar(select(func.count()).select_from(Person).where(
            Person.is_registered, ~exists().where(Delivery.person_key == Person.person_key)))
    assert len(counts) == 52
    assert min(n for _, n in counts) >= 3
    assert gap >= 200
