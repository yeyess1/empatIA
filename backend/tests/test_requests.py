"""Lado ciudadano de las solicitudes (Flujo 2 pasos 4-8) contra la BD real.

Todo corre en una transacción que se revierte: no quedan filas (borradores, solicitudes, bitácora).
Jorge (CC 1088000202) se registra primero con POST /registro, como en la demo.
"""

import uuid
from datetime import UTC, datetime, timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_db
from app.core import crypto
from app.core.citizen_token import issue_citizen_token
from app.db.session import engine
from app.main import app
from app.models import AuditLog, Comuna, Draft, Person, Program, Request, RequestEvent, VaultIdentity

PEREIRA = "66001"
JORGE_DOC = "1088000202"
CAPITAL = "Reactívate Pereira – Capital de trabajo"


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


@pytest.fixture
def client(db):
    app.dependency_overrides[get_db] = lambda: db
    try:
        yield TestClient(app, headers={"X-Forwarded-For": f"test-{uuid.uuid4().hex}"})
    finally:
        app.dependency_overrides.clear()


def _auth(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}


def _register_jorge(client, db) -> tuple[dict, dict]:
    cuba = db.scalars(select(Comuna).where(Comuna.municipality_code == PEREIRA, Comuna.name == "Cuba")).first()
    res = client.post("/api/v1/registro", json={
        "origin": "chat",
        "identity": {"doc_type": "CC", "doc_number": JORGE_DOC, "issue_date": "2010-07-02",
                     "full_name": "Jorge Iván Ramírez Ospina", "phone": "3104567890"},
        "business": {"formality": "informal", "trade": "juices", "modality": "ambulant"},
        "location": {"municipality_code": PEREIRA, "comuna_id": str(cuba.id)},
        "impact": {"losses": ["stand", "merchandise"], "estimated_loss_range": "1m_5m"},
        "consent": {"accepted": True, "version": "registro-v1"},
    })
    assert res.status_code == 201, res.text
    body = res.json()
    space = client.get("/api/v1/mi-espacio", headers=_auth(body["citizen_token"])).json()
    unit = next(u for u in space["productive_units"] if u["folio"] == body["folio"])
    return _auth(body["citizen_token"]), unit


def _capital(client) -> dict:
    res = client.get("/api/v1/programas", params={"municipio": "pereira"})
    assert res.status_code == 200, res.text
    return next(p for p in res.json() if p["name"] == CAPITAL)


def _complete_draft(client, auth, unit, program) -> dict:
    draft = client.post("/api/v1/borradores", json={"kind": "request", "origin": "chat"}, headers=auth).json()
    res = client.patch(f"/api/v1/borradores/{draft['id']}", headers=auth, json={
        "source": "chat", "fields": {"productive_unit_id": unit["id"], "program_id": program["id"]}})
    assert res.status_code == 200, res.text
    res = client.patch(f"/api/v1/borradores/{draft['id']}", headers=auth, json={
        "source": "form", "current_step": 3, "fields": {"narrative": "Se me cayó el carrito de jugos en el sismo."}})
    assert res.status_code == 200, res.text
    return res.json()


def _submit(client, auth, draft_id) -> object:
    return client.post("/api/v1/solicitudes", headers=auth, json={
        "draft_id": draft_id, "phone": "+57 311 222 3344", "consent": {"accepted": True, "version": "solicitud-v1"}})


def test_open_programs_pereira(client):
    res = client.get("/api/v1/programas", params={"municipio": PEREIRA})
    assert res.status_code == 200, res.text
    programs = res.json()
    assert programs and all(PEREIRA in {m["code"] for m in p["municipalities"]} for p in programs)
    capital = next(p for p in programs if p["name"] == CAPITAL)
    assert capital["entity"]["name"] == "Alcaldía de Pereira"
    assert capital["support_types"][0]["label"] == "Capital de trabajo" and capital["support_types"][0]["description"]
    assert capital["amount_per_person_cop"] == 1000000
    assert capital["slots_remaining"] <= capital["slots"]
    assert capital["comunas"] is None and capital["coverage_label"] == "Todo el municipio"

    by_type = client.get("/api/v1/programas", params={"municipio": "Pereira", "tipo": "transfer"}).json()
    assert by_type and all(p["support_types"][0]["value"] == "transfer" for p in by_type)
    assert client.get("/api/v1/programas", params={"municipio": "Bogotá"}).status_code == 404
    assert client.get("/api/v1/programas", params={"tipo": "casa"}).status_code == 422


def test_flow_2_draft_and_submit(client, db):
    auth, unit = _register_jorge(client, db)
    program = _capital(client)

    # Borrador desde el chat.
    res = client.post("/api/v1/borradores", json={"kind": "request", "origin": "chat"}, headers=auth)
    assert res.status_code == 201, res.text
    draft = res.json()
    assert draft["current_step"] == 1 and draft["progress_label"] == "1 de 4" and not draft["complete"]
    assert {m["field"] for m in draft["missing_fields"]} == {
        "productive_unit_id", "losses", "program_id", "support_type", "narrative"}
    did = draft["id"]

    # El chat propone el negocio y el programa: lo perdido se precarga del registro y el tipo del programa.
    res = client.patch(f"/api/v1/borradores/{did}", headers=auth, json={
        "source": "chat", "fields": {"productive_unit_id": unit["id"], "program_id": program["id"]}})
    assert res.status_code == 200, res.text
    draft = res.json()
    assert draft["fields"]["losses"] == ["stand", "merchandise"]
    assert draft["fields"]["support_type"] == "working_capital"
    assert draft["labels"]["support_type"] == "Capital de trabajo"
    assert draft["labels"]["productive_unit"]["comuna"] == "Cuba"
    assert draft["labels"]["program"]["entity_name"] == "Alcaldía de Pereira"
    assert draft["field_sources"]["program_id"] == "chat"
    assert [m["field"] for m in draft["missing_fields"]] == ["narrative"]
    assert draft["suggested_step"] == 3 and draft["progress_label"] == "3 de 4"

    # Valores fuera de catálogo o datos personales → 422 en español; el borrador no cambia.
    res = client.patch(f"/api/v1/borradores/{did}", headers=auth, json={
        "source": "chat", "fields": {"support_type": "rent"}})
    assert res.status_code == 422 and "no ofrece" in res.json()["detail"][0]["msg"]
    res = client.patch(f"/api/v1/borradores/{did}", headers=auth, json={
        "source": "chat", "fields": {"phone": "3104567890"}})
    assert res.status_code == 422
    res = client.patch(f"/api/v1/borradores/{did}", headers=auth, json={
        "source": "form", "fields": {"narrative": "x" * 1001}})
    assert res.status_code == 422 and "1.000" in res.json()["detail"][0]["msg"]
    res = client.patch(f"/api/v1/borradores/{did}", headers=auth, json={
        "source": "chat", "fields": {"productive_unit_id": str(uuid.uuid4())}})
    assert res.status_code == 422

    # Incompleto → 422 al enviar.
    assert _submit(client, auth, did).status_code == 422

    # El formulario completa el relato.
    res = client.patch(f"/api/v1/borradores/{did}", headers=auth, json={
        "source": "form", "current_step": 4, "fields": {"narrative": "  Se me cayó el carrito y perdí la fruta.  "}})
    assert res.status_code == 200, res.text
    draft = res.json()
    assert draft["complete"] and draft["progress_label"] == "4 de 4" and draft["current_step"] == 4
    assert draft["fields"]["narrative"] == "Se me cayó el carrito y perdí la fruta."
    assert draft["field_sources"]["narrative"] == "form"
    assert client.get(f"/api/v1/borradores/{did}", headers=auth).json()["complete"]

    # Envío: constancia 201.
    res = _submit(client, auth, did)
    assert res.status_code == 201, res.text
    cert = res.json()
    assert cert["folio"].startswith("SOL-") and cert["masked"] == "CC ****0202"
    assert cert["support_type_label"] == "Capital de trabajo" and cert["entity_name"] == "Alcaldía de Pereira"
    assert cert["seal"] == {"text": "CONSTANCIA EMITIDA · VERIFICADO"}
    assert cert["status"] == "received" and cert["status_label"] == "Recibida"
    assert cert["channel"] == "chat" and len(cert["next_steps"]) == 3
    assert cert["share_text"].startswith(f"Mi solicitud en EmpatIA: {cert['folio']}")
    assert cert["whatsapp_url"].startswith("https://wa.me/?text=")

    request = db.scalars(select(Request).where(Request.folio == cert["folio"])).one()
    assert request.channel == "chat" and request.program_id == uuid.UUID(program["id"])
    assert request.auto_checks == {"registered": True, "previous_same_type": False, "open_same_type": False,
                                   "rud": None, "rud_note": "Sin datos RUD"}
    assert "phone" not in str(request.form_fields) and request.form_fields["losses"] == ["stand", "merchandise"]
    assert db.scalars(select(RequestEvent).where(RequestEvent.request_id == request.id)).one().status == "received"
    assert db.get(Draft, uuid.UUID(did)) is None
    assert db.scalars(select(AuditLog).where(AuditLog.record_id == cert["folio"])).one().action == "submit_request"
    key = crypto.person_key("CC", JORGE_DOC)
    vault = db.get(VaultIdentity, key)
    identity = crypto.decrypt_identity(vault.ciphertext, vault.nonce, key, vault.key_version)
    assert identity["phone"] == "3112223344" and identity["full_name"] == "Jorge Iván Ramírez Ospina"

    # Estado con línea de tiempo y Mi espacio.
    res = client.get(f"/api/v1/solicitudes/{cert['folio'].lower()}", headers=auth)
    assert res.status_code == 200, res.text
    state = res.json()
    assert state["status_label"] == "Recibida" and state["program"]["name"] == CAPITAL
    assert [(e["status"], e["status_label"]) for e in state["timeline"]] == [("received", "Recibida")]
    assert state["timeline"][0]["note"] == "Solicitud recibida por chat"
    space = client.get("/api/v1/mi-espacio", headers=auth).json()
    assert space["requests"][0]["folio"] == cert["folio"] and space["requests"][0]["program_name"] == CAPITAL

    # Segunda solicitud del mismo tipo → 409 con el folio abierto.
    second = _complete_draft(client, auth, unit, program)
    res = _submit(client, auth, second["id"])
    assert res.status_code == 409 and cert["folio"] in res.json()["detail"]


def test_not_registered_is_409(client, db):
    number = "9900077001"
    key = crypto.person_key("CC", number)
    db.add(Person(person_key=key, doc_type="CC", doc_last4=crypto.last4(number), municipality_code=PEREIRA,
                  is_synthetic=True))
    db.flush()
    auth = _auth(issue_citizen_token(key)[0])
    draft = client.post("/api/v1/borradores", json={"origin": "form"}, headers=auth).json()
    res = _submit(client, auth, draft["id"])
    assert res.status_code == 409 and res.json()["detail"].startswith("Primero regístrate como comerciante")


def test_foreign_draft_404_and_expired_token_401(client, db):
    auth, unit = _register_jorge(client, db)
    draft = client.post("/api/v1/borradores", json={"origin": "chat"}, headers=auth).json()

    other = _auth(issue_citizen_token(crypto.person_key("CC", "9900077002"))[0])
    assert client.get(f"/api/v1/borradores/{draft['id']}", headers=other).status_code == 404
    res = client.patch(f"/api/v1/borradores/{draft['id']}", headers=other,
                       json={"source": "chat", "fields": {"narrative": "hola"}})
    assert res.status_code == 404 and res.json()["detail"] == "No encontramos ese borrador."
    assert client.get(f"/api/v1/borradores/{uuid.uuid4()}", headers=auth).status_code == 404

    old = datetime.now(UTC) - timedelta(hours=1)
    expired = _auth(issue_citizen_token(crypto.person_key("CC", JORGE_DOC), now=old)[0])
    assert client.get(f"/api/v1/borradores/{draft['id']}", headers=expired).status_code == 401
    assert client.post("/api/v1/borradores", json={"origin": "chat"}).status_code == 401
    assert client.get("/api/v1/solicitudes/SOL-2026-999999", headers=auth).status_code == 404


def test_program_not_covering_comuna_is_422(client, db):
    auth, unit = _register_jorge(client, db)
    other = db.scalars(select(Comuna).where(Comuna.municipality_code == PEREIRA, Comuna.name != "Cuba")).first()
    capital = db.scalars(select(Program).where(Program.name == CAPITAL)).one()
    program = Program(entity_id=capital.entity_id, name="test_ Programa solo otra comuna",
                      support_types=["working_capital"], municipalities=[PEREIRA], is_open=True,
                      amount_per_person_cop=100000, slots=10, comuna_ids=[other.id])
    db.add(program)
    db.flush()
    offers = client.get("/api/v1/programas", params={"municipio": PEREIRA}).json()
    offer = next(p for p in offers if p["id"] == str(program.id))
    assert offer["coverage_label"] == f"Comunas: {other.name}" and offer["slots_remaining"] == 10
    draft = client.post("/api/v1/borradores", json={"origin": "form"}, headers=auth).json()
    res = client.patch(f"/api/v1/borradores/{draft['id']}", headers=auth, json={
        "source": "form", "fields": {"productive_unit_id": unit["id"], "program_id": str(program.id)}})
    assert res.status_code == 422, res.text
    assert res.json()["detail"][0]["msg"] == "Este programa no cubre la comuna de tu negocio. Elige otro programa."
