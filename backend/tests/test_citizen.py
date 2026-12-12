"""Consulta ciudadana, Mi espacio y «Sí lo recibí» (Flujo 1) contra la BD real.

Todo corre en una transacción que se revierte: audit_log es de solo inserción, así que los fallos
de consulta y las confirmaciones de prueba no pueden borrarse después. Cédulas en el rango 99000xxxxx.
Cada prueba usa una IP falsa propia (X-Forwarded-For) para no compartir el contador de intentos.
"""

import uuid
from datetime import UTC, date, datetime, timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.deps import get_db
from app.core import crypto
from app.core.citizen_token import issue_citizen_token
from app.db.session import engine
from app.main import app
from app.models import AuditLog, Comuna, Delivery, Entity, Person, Program
from app.services import citizen as svc

PEREIRA_NIT = "891480999-3"
FUND_Z_NIT = "901276540-9"
DOC = "9900088101"
ISSUE = "2005-03-14"
NOT_FOUND = {"detail": "No encontramos apoyos registrados con esos datos"}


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


def _person(db, number: str, issue: str | None) -> Person:
    key = crypto.person_key("CC", number)
    person = Person(
        person_key=key, doc_type="CC", doc_last4=crypto.last4(number), municipality_code="66001",
        issue_date_hmac=crypto.issue_date_hmac(key, issue) if issue else None, is_synthetic=True,
    )
    db.add(person)
    db.flush()
    return person


def _delivery(db, person: Person, nit: str, support_type: str, legal_basis: str) -> Delivery:
    entity = db.scalars(select(Entity).where(Entity.nit == nit)).one()
    program = db.scalars(select(Program).where(Program.entity_id == entity.id)).first()
    comuna = db.scalars(select(Comuna).where(Comuna.municipality_code == "66001")).first()
    delivery = Delivery(
        person_key=person.person_key, beneficiary_kind="natural_person", entity_id=entity.id,
        program_id=program.id, support_type=support_type, amount_cop=1_000_000,
        delivered_at=date(2026, 9, 15), municipality_code="66001", zone="urban", comuna_id=comuna.id,
        legal_basis=legal_basis, is_synthetic=True,
    )
    db.add(delivery)
    db.flush()
    db.refresh(delivery)
    return delivery


@pytest.fixture
def ctx(db):
    maria = _person(db, DOC, ISSUE)
    d1 = _delivery(db, maria, PEREIRA_NIT, "transfer", "public")
    d2 = _delivery(db, maria, FUND_Z_NIT, "working_capital", "A")
    app.dependency_overrides[get_db] = lambda: db
    headers = {"X-Forwarded-For": f"test-{uuid.uuid4().hex}"}
    try:
        yield {"client": TestClient(app, headers=headers), "maria": maria, "d1": d1, "d2": d2, "headers": headers}
    finally:
        app.dependency_overrides.clear()


def _consulta(client, number=DOC, issue=ISSUE):
    return client.post("/api/v1/consulta", json={"doc_type": "CC", "doc_number": number, "issue_date": issue})


def test_consulta_ok_returns_space_and_token(ctx):
    res = _consulta(ctx["client"], number="9.900.088.101")
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["masked"] == "CC ****8101"
    assert {d["folio"] for d in body["deliveries"]} == {ctx["d1"].folio, ctx["d2"].folio}
    entities = {d["entity_name"] for d in body["deliveries"]}
    assert entities == {"Alcaldía de Pereira", "Fundación Z"}
    for d in body["deliveries"]:
        assert d["status"] == "active" and d["status_label"] == "Recibido"
        assert d["can_confirm"] and d["can_dispute"]
    assert {d["support_type_label"] for d in body["deliveries"]} == {"Transferencia", "Capital de trabajo"}
    assert body["registered"] is False and body["productive_units"] == []
    assert body["requests"] == [] and body["reports"] == []
    assert body["citizen_token"] and body["token_type"] == "bearer"
    raw = res.text
    assert ctx["maria"].person_key not in raw.replace(body["citizen_token"], "")
    assert DOC not in raw

    space = ctx["client"].get("/api/v1/mi-espacio", headers={"Authorization": f"Bearer {body['citizen_token']}"})
    assert space.status_code == 200, space.text
    assert len(space.json()["deliveries"]) == 2
    assert "citizen_token" not in space.json()


def test_wrong_date_and_unknown_doc_give_same_404(ctx, db):
    no_date = _person(db, "9900088202", None)
    responses = [
        _consulta(ctx["client"], issue="2005-03-15"),            # fecha equivocada
        _consulta(ctx["client"], number="9900088999"),           # cédula inexistente
        _consulta(ctx["client"], number="9900088202"),           # persona sin fecha registrada
    ]
    assert no_date is not None
    for res in responses:
        assert res.status_code == 404
        assert res.json() == NOT_FOUND
    assert len({(r.status_code, r.content, r.headers.get("content-length")) for r in responses}) == 1
    failures = db.scalar(select(func.count()).select_from(AuditLog).where(
        AuditLog.action == "consulta_fallida",
        AuditLog.record_id == svc.ip_fingerprint(ctx["headers"]["X-Forwarded-For"]),
    ))
    assert failures == 3


def test_rate_limit_after_five_failures(ctx):
    for _ in range(5):
        assert _consulta(ctx["client"], issue="2001-01-01").status_code == 404
    blocked = _consulta(ctx["client"])  # incluso con los datos correctos
    assert blocked.status_code == 429
    assert blocked.json() == {"detail": "Demasiados intentos. Intenta de nuevo en 15 minutos."}
    other_ip = TestClient(app, headers={"X-Forwarded-For": f"test-{uuid.uuid4().hex}"})
    assert _consulta(other_ip).status_code == 200


def test_confirm_own_delivery_then_conflict(ctx, db):
    token = _consulta(ctx["client"]).json()["citizen_token"]
    auth = {"Authorization": f"Bearer {token}"}
    folio = ctx["d1"].folio

    res = ctx["client"].post(f"/api/v1/mis-entregas/{folio}/confirmar", headers=auth)
    assert res.status_code == 200, res.text
    assert res.json()["status"] == "confirmed" and res.json()["status_label"] == "Confirmada"
    assert res.json()["can_confirm"] is False
    db.refresh(ctx["d1"])
    assert ctx["d1"].status == "confirmed" and ctx["d1"].confirmed_at is not None
    assert db.scalar(select(func.count()).select_from(AuditLog).where(
        AuditLog.action == "confirm_delivery_citizen", AuditLog.record_id == folio)) == 1

    again = ctx["client"].post(f"/api/v1/mis-entregas/{folio}/confirmar", headers=auth)
    assert again.status_code == 409


def test_confirm_other_persons_delivery_is_404(ctx, db):
    other = _person(db, "9900088303", "2010-07-02")
    foreign = _delivery(db, other, PEREIRA_NIT, "transfer", "public")
    token, _ = issue_citizen_token(ctx["maria"].person_key)
    res = ctx["client"].post(f"/api/v1/mis-entregas/{foreign.folio}/confirmar",
                             headers={"Authorization": f"Bearer {token}"})
    assert res.status_code == 404
    db.refresh(foreign)
    assert foreign.status == "active"


def test_expired_or_missing_token_is_401(ctx):
    expired, _ = issue_citizen_token(ctx["maria"].person_key, now=datetime.now(UTC) - timedelta(minutes=16))
    res = ctx["client"].get("/api/v1/mi-espacio", headers={"Authorization": f"Bearer {expired}"})
    assert res.status_code == 401
    assert "expiró" in res.json()["detail"]
    assert ctx["client"].get("/api/v1/mi-espacio").status_code == 401
    res = ctx["client"].post(f"/api/v1/mis-entregas/{ctx['d1'].folio}/confirmar",
                             headers={"Authorization": "Bearer no-es-un-token"})
    assert res.status_code == 401
