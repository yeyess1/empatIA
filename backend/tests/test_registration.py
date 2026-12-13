"""Registro del comerciante (Vista 1.5), catálogos y municipios contra la BD real.

Todo corre en una transacción que se revierte (audit_log es de solo inserción): no quedan filas.
Personas de prueba en el rango 99000xxxxx, salvo Jorge (Flujo 2), que no se siembra.
Cada prueba usa una IP falsa propia (X-Forwarded-For) para no compartir el contador de intentos.
"""

import copy
import uuid

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.deps import get_db, get_optional_user
from app.core import crypto
from app.db.session import engine
from app.main import app
from app.models import AppUser, AuditLog, Comuna, Entity, Person, ProductiveUnit, VaultIdentity
from app.services import citizen as citizen_svc
from app.services.registration import CONFLICT_MESSAGE

PEREIRA = "66001"
MANIZALES = "17001"
PEREIRA_NIT = "891480999-3"
JORGE_DOC = "1088000202"
JORGE_NAME = "Jorge Iván Ramírez Ospina"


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


def _comuna(db, municipality_code: str, name: str | None = None) -> Comuna:
    stmt = select(Comuna).where(Comuna.municipality_code == municipality_code)
    if name:
        stmt = stmt.where(Comuna.name == name)
    return db.scalars(stmt.order_by(Comuna.code)).first()


@pytest.fixture
def ctx(db):
    state = {"agent": None}
    app.dependency_overrides[get_db] = lambda: db
    app.dependency_overrides[get_optional_user] = lambda: state["agent"]
    headers = {"X-Forwarded-For": f"test-{uuid.uuid4().hex}"}
    state.update(client=TestClient(app, headers=headers), headers=headers,
                 cuba=_comuna(db, PEREIRA, "Cuba"))
    try:
        yield state
    finally:
        app.dependency_overrides.clear()


def _body(ctx, *, doc=JORGE_DOC, issue="2010-07-02", origin="chat", **business) -> dict:
    return {
        "origin": origin,
        "identity": {"doc_type": "CC", "doc_number": doc, "issue_date": issue,
                     "full_name": JORGE_NAME, "phone": "+57 310 456 7890"},
        "business": {"formality": "informal", "trade": "juices", "modality": "ambulant", **business},
        "location": {"municipality_code": PEREIRA, "comuna_id": str(ctx["cuba"].id)},
        "impact": {"losses": ["stand", "merchandise"], "estimated_loss_range": "1m_5m"},
        "consent": {"accepted": True, "version": "registro-v1"},
    }


def _person(db, number: str, issue: str | None) -> Person:
    key = crypto.person_key("CC", number)
    person = Person(
        person_key=key, doc_type="CC", doc_last4=crypto.last4(number), municipality_code=PEREIRA,
        issue_date_hmac=crypto.issue_date_hmac(key, issue) if issue else None, is_synthetic=True,
    )
    db.add(person)
    db.flush()
    return person


def _locs(res) -> set[tuple]:
    return {tuple(e["loc"]) for e in res.json()["detail"]}


def test_catalogs_and_municipalities(ctx):
    cat = ctx["client"].get("/api/v1/catalogos")
    assert cat.status_code == 200, cat.text
    body = cat.json()
    assert {"value": "juices", "label": "Jugos"} in body["trades"]
    assert {"value": "ambulant", "label": "Ambulante"} in body["modalities"]
    assert {i["value"] for i in body["losses"]} == {"stand", "merchandise", "customers", "tools", "displaced"}
    assert len(body["loss_ranges"]) == 4 and len(body["support_types"]) == 8  # incluye «Otro» (migración 0004)
    assert body["consent_version"]

    res = ctx["client"].get("/api/v1/municipios")
    assert res.status_code == 200, res.text
    munis = {m["code"]: m for m in res.json()}
    assert {PEREIRA, MANIZALES} <= set(munis)
    assert "Cuba" in {c["name"] for c in munis[PEREIRA]["comunas"]}
    assert munis[PEREIRA]["comunas"][0]["geometry"] is None

    geo = ctx["client"].get("/api/v1/municipios", params={"con_geometria": "true"}).json()
    comuna = geo[0]["comunas"][0]
    assert comuna["geometry"]["type"] == "MultiPolygon" and len(comuna["centroid"]) == 2


def test_register_informal_jorge(ctx, db):
    res = ctx["client"].post("/api/v1/registro", json=_body(ctx))
    assert res.status_code == 201, res.text
    body = res.json()
    assert body["folio"].startswith("REG-")
    assert body["masked"] == "CC ****0202"
    assert body["municipality"] == {"code": PEREIRA, "name": "Pereira"}
    assert body["comuna"]["name"] == "Cuba"
    assert body["business"]["trade_label"] == "Jugos" and body["business"]["modality_label"] == "Ambulante"
    assert body["business"]["losses_labels"] == ["Puesto o local", "Mercancía"]
    assert body["origin"] == "chat" and body["citizen_token"] and body["created_at"]
    assert JORGE_DOC not in res.text and JORGE_NAME not in res.text

    key = crypto.person_key("CC", JORGE_DOC)
    person = db.get(Person, key)
    assert person.is_registered and person.issue_date_hmac == crypto.issue_date_hmac(key, "2010-07-02")
    assert person.doc_last4 == "0202" and person.is_synthetic is False
    vault = db.get(VaultIdentity, key)
    assert JORGE_NAME.encode() not in vault.ciphertext and b"Jorge" not in vault.ciphertext
    identity = crypto.decrypt_identity(vault.ciphertext, vault.nonce, key, vault.key_version)
    assert identity["full_name"] == JORGE_NAME and identity["doc_number"] == JORGE_DOC
    assert identity["phone"] == "3104567890"
    unit = db.scalars(select(ProductiveUnit).where(ProductiveUnit.folio == body["folio"])).one()
    assert unit.origin == "chat" and unit.registered_by_user_id is None and unit.consent_at is not None
    audit = db.scalars(select(AuditLog).where(AuditLog.record_id == body["folio"])).one()
    assert audit.action == "register_merchant" and JORGE_DOC not in str(audit.after)

    # Constancia con el token ciudadano; otro folio no es suyo.
    auth = {"Authorization": f"Bearer {body['citizen_token']}"}
    cert = ctx["client"].get(f"/api/v1/registro/{body['folio']}", headers=auth)
    assert cert.status_code == 200, cert.text
    assert cert.json()["folio"] == body["folio"] and "citizen_token" not in cert.json()
    other = db.scalars(select(ProductiveUnit.folio).where(ProductiveUnit.person_key != key)).first()
    assert ctx["client"].get(f"/api/v1/registro/{other}", headers=auth).status_code == 404
    assert ctx["client"].get(f"/api/v1/registro/{body['folio']}").status_code == 401


def test_formal_without_nit_is_422(ctx):
    body = _body(ctx, doc="9900077101", formality="formal", modality=None,
                 mercantile_registration="MM-12345", business_address="Cra 8 # 20-15")
    res = ctx["client"].post("/api/v1/registro", json=body)
    assert res.status_code == 422
    assert _locs(res) == {("body", "business", "nit")}
    assert "NIT" in res.json()["detail"][0]["msg"]


def test_comuna_from_other_municipality_is_422(ctx, db):
    body = _body(ctx, doc="9900077102")
    body["location"]["comuna_id"] = str(_comuna(db, MANIZALES).id)
    res = ctx["client"].post("/api/v1/registro", json=body)
    assert res.status_code == 422
    assert _locs(res) == {("body", "location", "comuna_id")}
    assert res.json()["detail"][0]["msg"] == "Elige una comuna de Pereira."


def test_invalid_fields_give_spanish_messages(ctx):
    body = _body(ctx, doc="9900077103", modality=None)
    body["identity"]["phone"] = "601 333 4455"
    body["consent"]["accepted"] = False
    body["impact"]["losses"] = []
    res = ctx["client"].post("/api/v1/registro", json=body)
    assert res.status_code == 422
    msgs = {tuple(e["loc"]): e["msg"] for e in res.json()["detail"]}
    assert msgs[("body", "impact", "losses")] == "Elige al menos una opción."
    body["impact"]["losses"] = ["stand"]
    res = ctx["client"].post("/api/v1/registro", json=body)
    assert _locs(res) == {
        ("body", "identity", "phone"), ("body", "business", "modality"), ("body", "consent", "accepted"),
    }


def test_existing_person_without_date_is_completed(ctx, db):
    doc = "9900077104"
    person = _person(db, doc, None)  # creada por una entrega: sin fecha ni bóveda
    res = ctx["client"].post("/api/v1/registro", json=_body(ctx, doc=doc, origin="form"))
    assert res.status_code == 201, res.text
    db.refresh(person)
    assert person.is_registered
    assert person.issue_date_hmac == crypto.issue_date_hmac(person.person_key, "2010-07-02")
    assert db.get(VaultIdentity, person.person_key) is not None
    assert res.json()["origin"] == "form"


def test_different_date_is_generic_409_and_counts(ctx, db):
    doc = "9900077105"
    person = _person(db, doc, "1999-01-01")
    res = ctx["client"].post("/api/v1/registro", json=_body(ctx, doc=doc))
    assert res.status_code == 409
    assert res.json() == {"detail": CONFLICT_MESSAGE}
    units = db.scalar(select(func.count()).select_from(ProductiveUnit)
                      .where(ProductiveUnit.person_key == person.person_key))
    assert units == 0 and db.get(VaultIdentity, person.person_key) is None
    failures = db.scalar(select(func.count()).select_from(AuditLog).where(
        AuditLog.action == citizen_svc.FAILED_ACTION,
        AuditLog.record_id == citizen_svc.ip_fingerprint(ctx["headers"]["X-Forwarded-For"]),
    ))
    assert failures == 1


def test_rate_limit_shared_with_consulta(ctx, db):
    doc = "9900077106"
    _person(db, doc, "1999-01-01")
    for _ in range(citizen_svc.MAX_FAILED_ATTEMPTS):
        assert ctx["client"].post("/api/v1/registro", json=_body(ctx, doc=doc)).status_code == 409
    blocked = ctx["client"].post("/api/v1/registro", json=_body(ctx, doc="9900077107"))
    assert blocked.status_code == 429


def test_second_productive_unit(ctx, db):
    doc = "9900077108"
    first = ctx["client"].post("/api/v1/registro", json=_body(ctx, doc=doc))
    assert first.status_code == 201, first.text
    second_body = _body(ctx, doc=doc, origin="form", formality="formal", trade="other",
                        trade_other="Venta de lotería", modality=None, nit="10880002-1",
                        mercantile_registration="MM-998877", business_address="Calle 19 # 7-40 local 3")
    second_body["identity"]["phone"] = "3201112233"
    second = ctx["client"].post("/api/v1/registro", json=second_body)
    assert second.status_code == 201, second.text
    assert second.json()["folio"] != first.json()["folio"]
    assert second.json()["business"]["trade_label"] == "Venta de lotería"
    key = crypto.person_key("CC", doc)
    units = db.scalars(select(ProductiveUnit).where(ProductiveUnit.person_key == key)).all()
    assert {u.formality for u in units} == {"informal", "formal"}
    vault = db.get(VaultIdentity, key)
    assert crypto.decrypt_identity(vault.ciphertext, vault.nonce, key)["phone"] == "3201112233"


def test_field_agent_registration(ctx, db):
    entity = db.scalars(select(Entity).where(Entity.nit == PEREIRA_NIT)).one()
    ctx["agent"] = db.scalars(select(AppUser).where(
        AppUser.entity_id == entity.id, AppUser.role == "entity_operator")).first()
    body = copy.deepcopy(_body(ctx, doc="9900077109", origin="form"))
    res = ctx["client"].post("/api/v1/registro", json=body)
    assert res.status_code == 201, res.text
    assert res.json()["origin"] == "field_agent" and res.json()["origin_label"] == "Gestor en campo"
    unit = db.scalars(select(ProductiveUnit).where(ProductiveUnit.folio == res.json()["folio"])).one()
    assert unit.registered_by_user_id == ctx["agent"].id




def test_formal_without_mercantile_registration_is_201(ctx):
    """La matrícula mercantil es opcional: al formal le basta el NIT o RUT (migración 0007)."""
    body = _body(ctx, doc="9900077199", formality="formal", modality=None,
                 nit="900123456-7", business_address="Calle 19 # 7-40")
    res = ctx["client"].post("/api/v1/registro", json=body)
    assert res.status_code == 201, res.text
