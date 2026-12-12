"""Regla de duplicados contra la BD real, dentro de una transacción que se revierte (base compartida)."""

import uuid
from datetime import date

import pytest
from sqlalchemy import select

from app.db.session import engine
from app.models import Comuna, Delivery, Entity, Person, Program
from app.services.duplicates import find_previous_delivery
from sqlalchemy.orm import Session


@pytest.fixture
def db():
    conn = engine.connect()
    trans = conn.begin()
    session = Session(bind=conn, autoflush=False, join_transaction_mode="create_savepoint")
    try:
        yield session
    finally:
        session.close()
        trans.rollback()
        conn.close()


def _delivery(person_key, entity, program, comuna, support_type, status, delivered_at):
    return Delivery(
        id=uuid.uuid4(),
        folio=f"test_ENT-{uuid.uuid4().hex[:10]}",  # explícito: no consume la secuencia de folios
        person_key=person_key,
        beneficiary_kind="natural_person",
        entity_id=entity.id,
        program_id=program.id,
        support_type=support_type,
        amount_cop=500_000,
        delivered_at=delivered_at,
        municipality_code=comuna.municipality_code,
        zone="urban",
        comuna_id=comuna.id,
        legal_basis="public",
        status=status,
        is_synthetic=True,
    )


def test_find_previous_delivery(db):
    comuna = db.scalars(select(Comuna).limit(1)).one()
    entity = Entity(
        id=uuid.uuid4(), nit=f"test_{uuid.uuid4().hex[:9]}", name="test_Alcaldía de Pereira",
        kind="public", municipality_code=comuna.municipality_code, is_synthetic=True,
    )
    program = Program(id=uuid.uuid4(), entity_id=entity.id, name="test_Reactiva tu negocio",
                      support_types=["transfer", "rent"])
    pk = f"test_{uuid.uuid4().hex}"
    other_pk = f"test_{uuid.uuid4().hex}"
    db.add_all([
        entity,
        Person(person_key=pk, doc_type="CC", doc_last4="0101", is_synthetic=True),
        Person(person_key=other_pk, doc_type="CC", doc_last4="0202", is_synthetic=True),
    ])
    db.flush()
    db.add(program)
    db.flush()

    # Sin entregas: no hay duplicado.
    assert find_previous_delivery(db, pk, "transfer") is None

    # Una entrega cancelada no cuenta.
    db.add(_delivery(pk, entity, program, comuna, "transfer", "cancelled", date(2026, 3, 1)))
    db.flush()
    assert find_previous_delivery(db, pk, "transfer") is None

    # Entregas vigentes (active/disputed) sí cuentan; devuelve la más reciente.
    old = _delivery(pk, entity, program, comuna, "transfer", "active", date(2026, 3, 5))
    recent = _delivery(pk, entity, program, comuna, "transfer", "disputed", date(2026, 3, 10))
    db.add_all([old, recent])
    db.flush()
    assert find_previous_delivery(db, pk, "transfer").id == recent.id

    # Otro tipo de apoyo u otra persona: no es duplicado.
    assert find_previous_delivery(db, pk, "rent") is None
    assert find_previous_delivery(db, other_pk, "transfer") is None
