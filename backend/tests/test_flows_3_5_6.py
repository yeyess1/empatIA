"""Camino feliz de los Flujos 3, 5 y 6 contra la BD real, en una transacción que se revierte (no deja filas).

Flujo 3: Jorge se registra y pide capital de trabajo → la Alcaldía lo ve en la bandeja, abre la ficha,
aprueba y marca como entregada → Jorge ve la entrega en /consulta.
Flujo 5: María toca «No lo recibí» en ENT-2026-004987 → REP + disputa; la Fundación Z ve la disputa
sin el texto del reporte.
Flujo 6: el ente de control ve el reporte agrupado, lo remite a Procuraduría y revela una identidad.
"""

import uuid

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, get_db
from app.core import crypto
from app.core.citizen_token import issue_citizen_token
from app.db.session import engine
from app.main import app
from app.models import AppUser, Comuna, Delivery, Dispute, IdentityAccess, Program, Report, Request, ViewLog

PEREIRA = "66001"
JORGE_DOC = "1088000202"
MARIA_DOC = "1088000101"
FUND_Z_FOLIO = "ENT-2026-004987"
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
def ctx(db):
    state = {"user": None}
    app.dependency_overrides[get_db] = lambda: db
    app.dependency_overrides[get_current_user] = lambda: state["user"]
    state["client"] = TestClient(app, headers={"X-Forwarded-For": f"test-{uuid.uuid4().hex}"})
    try:
        yield state
    finally:
        app.dependency_overrides.clear()


def _as(ctx, db, email):
    ctx["user"] = db.scalars(select(AppUser).where(AppUser.email == email)).one()


def _auth(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}


def _maria(ctx):
    return _auth(issue_citizen_token(crypto.person_key("CC", MARIA_DOC))[0])


def _ok(res, code=200):
    assert res.status_code == code, res.text
    return res.json()


def test_flow3_review_and_deliver(ctx, db):
    c = ctx["client"]
    # Flujo 2 (previo): Jorge se registra y envía su solicitud.
    cuba = db.scalars(select(Comuna).where(Comuna.municipality_code == PEREIRA, Comuna.name == "Cuba")).first()
    reg = _ok(c.post("/api/v1/registro", json={
        "origin": "chat",
        "identity": {"doc_type": "CC", "doc_number": JORGE_DOC, "issue_date": "2010-07-02",
                     "full_name": "Jorge Iván Ramírez Ospina", "phone": "3104567890"},
        "business": {"formality": "informal", "trade": "juices", "modality": "ambulant"},
        "location": {"municipality_code": PEREIRA, "comuna_id": str(cuba.id)},
        "impact": {"losses": ["stand", "merchandise"], "estimated_loss_range": "1m_5m"},
        "consent": {"accepted": True, "version": "registro-v1"},
    }), 201)
    auth = _auth(reg["citizen_token"])
    unit = next(u for u in _ok(c.get("/api/v1/mi-espacio", headers=auth))["productive_units"]
                if u["folio"] == reg["folio"])
    program = next(p for p in _ok(c.get("/api/v1/programas", params={"municipio": PEREIRA})) if p["name"] == CAPITAL)
    draft = _ok(c.post("/api/v1/borradores", json={"kind": "request", "origin": "chat"}, headers=auth), 201)
    _ok(c.patch(f"/api/v1/borradores/{draft['id']}", headers=auth, json={"source": "chat", "fields": {
        "productive_unit_id": unit["id"], "program_id": program["id"],
        "narrative": "Se me cayó el carrito de jugos en el sismo y perdí la fruta."}}))
    sol = _ok(c.post("/api/v1/solicitudes", headers=auth, json={
        "draft_id": draft["id"], "phone": "3112223344", "consent": {"accepted": True, "version": "solicitud-v1"}}),
        201)["folio"]

    # Paso 2: bandeja de la Alcaldía.
    _as(ctx, db, "funcionario.pereira@demo.gov.co")
    inbox = _ok(c.get("/api/v1/bandeja/solicitudes", params={"estado": "received", "comuna": str(cuba.id),
                                                             "limit": 500}))
    item = next(i for i in inbox["items"] if i["folio"] == sol)
    assert item["document_masked"] == "CC ****0202" and item["comuna_name"] == "Cuba"
    assert item["status_label"] == "Recibida" and item["days_waiting"] == 0 and item["program_name"] == CAPITAL

    # Paso 4: ficha (queda en el log de visualizaciones).
    ficha = _ok(c.get(f"/api/v1/solicitudes/{sol}/ficha"))
    assert ficha["registration"]["folio"] == reg["folio"]
    assert ficha["registration"]["formality_label"] == "Informal"
    assert ficha["registration"]["modality_label"] == "Ambulante"
    checks = {k["code"]: k for k in ficha["checks"]}
    assert checks["registered"]["ok"] and checks["previous_support"]["label"] == "Sin apoyos previos"
    assert ficha["narrative"].startswith("Se me cayó") and ficha["chat_trace"] is None
    assert ficha["suggested_amount_cop"] == 1_000_000 and ficha["can_review"] and len(ficha["checklist"]) == 4
    assert JORGE_DOC not in str(ficha)
    assert db.scalar(select(func.count()).select_from(ViewLog).where(
        ViewLog.record_table == "request", ViewLog.record_id == sol)) == 1

    # Paso 5: aprobar y marcar como entregada.
    review = _ok(c.post(f"/api/v1/solicitudes/{sol}/revision", json={
        "checklist": {code["code"]: True for code in ficha["checklist"]}, "decision": "approve"}))
    assert review["status"] == "approved"
    out = _ok(c.post(f"/api/v1/solicitudes/{sol}/entregar", json={"receipt_code": "CE-2026-0931"}), 201)
    assert out["request_status_label"] == "Entregada"
    entrega = out["delivery"]
    assert entrega["amount_cop"] == 1_000_000 and entrega["document_masked"] == "CC ****0202"
    assert JORGE_DOC not in str(out)
    request = db.scalars(select(Request).where(Request.folio == sol)).one()
    assert db.scalars(select(Delivery).where(Delivery.folio == entrega["folio"])).one().request_id == request.id
    assert [e["status"] for e in _ok(c.get(f"/api/v1/solicitudes/{sol}/ficha"))["timeline"]] == [
        "received", "approved", "delivered"]

    # Paso 6: Jorge consulta y ve «Recibido».
    space = _ok(c.post("/api/v1/consulta", json={"doc_type": "CC", "doc_number": JORGE_DOC,
                                                  "issue_date": "2010-07-02"}))
    mine = next(d for d in space["deliveries"] if d["folio"] == entrega["folio"])
    assert mine["status_label"] == "Recibido" and mine["entity_name"] == "Alcaldía de Pereira"


def _dispute_maria(ctx, db) -> str:
    c = ctx["client"]
    out = _ok(c.post(f"/api/v1/mis-entregas/{FUND_Z_FOLIO}/disputa", headers=_maria(ctx),
                     json={"comment": "No reconozco esta entrega."}), 201)
    assert out["report_folio"].startswith("REP-") and out["delivery_status_label"] == "En disputa"
    # El chat completa el reporte (Modo 2): el texto queda solo en el reporte.
    _ok(c.patch(f"/api/v1/reportes/{out['report_folio']}", headers=_maria(ctx),
                json={"description": "Un intermediario se quedó con la mitad."}))
    return out["report_folio"]


def test_flow5_maria_disputes_and_fundacion_z_sees_it(ctx, db):
    c = ctx["client"]
    rep = _dispute_maria(ctx, db)
    delivery = db.scalars(select(Delivery).where(Delivery.folio == FUND_Z_FOLIO)).one()
    assert delivery.status == "disputed"
    report = db.scalars(select(Report).where(Report.folio == rep)).one()
    assert report.kind == "not_received" and report.channel == "button" and report.is_anonymous
    assert report.delivery_id == delivery.id and report.suggested_classification == "intermediary"
    dispute = db.scalars(select(Dispute).where(Dispute.report_id == report.id)).one()
    assert dispute.status == "open" and (dispute.due_at - dispute.created_at).days >= 5

    mine = _ok(c.get(f"/api/v1/reportes/{rep}", headers=_maria(ctx)))
    assert mine["status_label"] == "Recibido" and mine["delivery_folio"] == FUND_Z_FOLIO
    assert rep in {r["folio"] for r in _ok(c.get("/api/v1/mi-espacio", headers=_maria(ctx)))["reports"]}

    # La Fundación Z ve la disputa y el comentario, nunca el texto del reporte.
    _as(ctx, db, "operador@fundacionz.org")
    res = c.get("/api/v1/alertas")
    alerts = _ok(res)
    item = next(d for d in alerts["disputes"] if d["delivery_folio"] == FUND_Z_FOLIO)
    assert item["citizen_comment"] == "No reconozco esta entrega." and item["document_masked"] == "CC ****0101"
    assert item["status_label"] == "Sin respuesta" and 0 < item["business_days_left"] <= 5
    for leak in ("intermediario", rep, MARIA_DOC):
        assert leak not in res.text

    # Aislamiento: la Alcaldía no ve la disputa de la Fundación Z.
    _as(ctx, db, "funcionario.pereira@demo.gov.co")
    assert FUND_Z_FOLIO not in c.get("/api/v1/alertas").text

    _as(ctx, db, "operador@fundacionz.org")
    answer = _ok(c.post(f"/api/v1/disputas/{item['id']}/respuesta", json={
        "response": "Adjuntamos el comprobante de la transferencia.", "status": "answered"}))
    assert answer["on_time"] and answer["status_label"] == "Respondida con evidencia"


def test_flow6_control_groups_refers_and_reveals(ctx, db):
    c = ctx["client"]
    rep = _dispute_maria(ctx, db)
    delivery = db.scalars(select(Delivery).where(Delivery.folio == FUND_Z_FOLIO)).one()
    program = db.get(Program, delivery.program_id)
    # Otros 3 reportes del mismo barrio y programa (anónimos, sin token).
    for text in ("El líder del barrio se quedó con una parte del apoyo.",
                 "Me pidieron 50 mil para meterme en la lista.",
                 "Nunca me llegó la plata de la fundación."):
        _ok(c.post("/api/v1/reportes", json={
            "kind": "other", "municipality_code": PEREIRA, "comuna_id": str(delivery.comuna_id),
            "reported_program_id": str(program.id), "description": text, "is_anonymous": True}), 201)

    _as(ctx, db, "control@demo.gov.co")
    summary = _ok(c.get("/api/v1/control/resumen"))
    assert summary["open_reports"] >= 4 and summary["disputes_unanswered"] >= 1 and summary["top_entities"]

    groups = _ok(c.get("/api/v1/control/reportes"))["groups"]
    group = next(g for g in groups if rep in {r["folio"] for r in g["reports"]})
    assert group["count"] >= 4 and program.name in group["label"]
    mine = next(r for r in group["reports"] if r["folio"] == rep)
    assert mine["suggested_classification"] == "intermediary" and mine["suggested_control_body"] == "Procuraduría"
    assert "intermediario" in mine["description"] and mine["reporter_masked"] is None

    updated = _ok(c.patch(f"/api/v1/control/reportes/{rep}", json={"status": "referred"}))
    assert updated["status_label"] == "Remitido a Procuraduría"
    assert _ok(c.get(f"/api/v1/reportes/{rep}", headers=_maria(ctx)))["status_label"] == "Remitido a Procuraduría"

    disputes = _ok(c.get("/api/v1/control/disputas"))
    assert any(d["delivery_folio"] == FUND_Z_FOLIO and d["document_masked"] == "CC ****0101" for d in disputes)
    duplicates = _ok(c.get("/api/v1/control/duplicados"))
    assert all(d["justification"] and "****" in d["document_masked"] for d in duplicates)
    risk = _ok(c.get("/api/v1/control/riesgo-entidades"))
    fz = next(e for e in risk if e["entity_name"] == "Fundación Z")
    assert fz["disputes"] >= 1 and fz["risk_ratio"] > 0 and fz["last_delivery_at"]

    # «Ver identidad» de ese solo registro: motivo obligatorio y bitácora.
    pk = crypto.person_key("CC", MARIA_DOC)
    before = db.scalar(select(func.count()).select_from(IdentityAccess).where(IdentityAccess.person_key == pk))
    res = c.post(f"/api/v1/control/identidad/entrega/{FUND_Z_FOLIO}/revelar",
                 json={"reason": f"Verificación de la disputa {rep}"})
    identity = _ok(res)
    assert res.headers["cache-control"] == "no-store"
    assert identity["doc_number"] == MARIA_DOC and identity["full_name"]
    access = db.scalars(select(IdentityAccess).where(IdentityAccess.person_key == pk)
                        .order_by(IdentityAccess.accessed_at.desc())).first()
    assert db.scalar(select(func.count()).select_from(IdentityAccess).where(IdentityAccess.person_key == pk)) == before + 1
    assert access.user_id == ctx["user"].id and access.reason == f"Verificación de la disputa {rep}"
