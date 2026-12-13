"""Registro individual de entregas con alerta de duplicado (Flujo 4, Vista 2.6) contra la BD real.

Todo corre en una transacción que se revierte (base compartida): no deja filas. Usa los usuarios
sembrados (ana@fundacionejemplo.org y funcionario.pereira@demo.gov.co) con override de get_current_user.
María (CC 1088000101) ya tiene ENT-2026-004512 (capital de trabajo, Alcaldía de Pereira) y
ENT-2026-004987 (transferencia, Fundación Z).
Nota: la secuencia de folios ENT avanza aunque la transacción se revierta.
"""

import uuid

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, get_db
from app.core import crypto
from app.db.session import engine
from app.main import app
from app.models import AppUser, AuditLog, Comuna, Delivery, DuplicateAlert, Person, Program, ViewLog
from app.services.deliveries import details_errors

MARIA_DOC = "1088000101"
FUND_Z_FOLIO = "ENT-2026-004987"
ALCALDIA_FOLIO = "ENT-2026-004512"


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


def _user(db, email) -> AppUser:
    return db.scalars(select(AppUser).where(AppUser.email == email)).one()


@pytest.fixture
def ctx(db):
    state = {"user": _user(db, "ana@fundacionejemplo.org")}
    app.dependency_overrides[get_db] = lambda: db
    app.dependency_overrides[get_current_user] = lambda: state["user"]
    state["client"] = TestClient(app)
    try:
        yield state
    finally:
        app.dependency_overrides.clear()


def _comuna(db, municipality_code, name=None) -> Comuna:
    stmt = select(Comuna).where(Comuna.municipality_code == municipality_code)
    if name:
        stmt = stmt.where(Comuna.name == name)
    return db.scalars(stmt.order_by(Comuna.code)).first()


def _fund_program(db, user) -> Program:
    return db.scalars(select(Program).where(Program.entity_id == user.entity_id,
                                            Program.support_types.contains(["transfer"]))).first()


def _kit_program(db, user) -> Program:
    """La Fundación Ejemplo no tiene programa de kit en la semilla: se crea uno de prueba (se revierte)."""
    program = Program(entity_id=user.entity_id, name="test_Kit humanitario Fundación Ejemplo",
                      support_types=["humanitarian_kit"], municipalities=["66001"], is_open=True,
                      amount_per_person_cop=350_000, slots=100)
    db.add(program)
    db.flush()
    return program


def _payload(db, program, **overrides):
    body = {
        "program_id": str(program.id), "doc_type": "CC", "doc_number": MARIA_DOC,
        "support_type": "transfer", "amount_cop": 800_000, "delivered_at": "2026-11-20",
        "details": {"medium": "digital_wallet", "transaction_number": "NQ-88412093"},
        "municipality_code": "66001", "zone": "urban", "comuna_id": str(_comuna(db, "66001", "Centro").id),
        "neighborhood": "Lago Uribe", "receipt_code": "RC-2026-1187",
    }
    body.update(overrides)
    return body


def _summary(ctx):
    r = ctx["client"].get("/api/v1/mi-entidad/resumen")
    assert r.status_code == 200, r.text
    return r.json()


def _count(db, model, *where):
    return db.scalar(select(func.count()).select_from(model).where(*where))


def test_my_entity_header(ctx, db):
    r = ctx["client"].get("/api/v1/mi-entidad")
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["header"] == ("Fundación Ejemplo · Encargada de la Alcaldía de Pereira · Convenio N.° 045-2026 · "
                              "Vigente hasta 31/03/2027")
    assert body["legal_basis"] == "A" and body["agreement"]["number"] == "045-2026"
    assert body["agreement"]["public_entity_name"] == "Alcaldía de Pereira"
    assert {"code": "66001", "name": "Pereira"} in body["agreement"]["scope_municipalities"]
    transfer = [p for p in body["programs"] if any(t["code"] == "transfer" for t in p["support_types"])]
    assert transfer and transfer[0]["support_types"][0]["label"] == "Transferencia"

    ctx["user"] = _user(db, "funcionario.pereira@demo.gov.co")
    body = ctx["client"].get("/api/v1/mi-entidad").json()
    assert body["header"] == "Alcaldía de Pereira · Entidad pública" and body["agreement"] is None


def test_flow4_duplicate_cancel_then_register_other_type(ctx, db):
    user = ctx["user"]
    pk = crypto.person_key("CC", MARIA_DOC)
    before = _summary(ctx)
    deliveries_before = _count(db, Delivery, Delivery.person_key == pk)

    # Pasos 2-4: transferencia $800.000 → alerta sin revelar la Fundación Z.
    r = ctx["client"].post("/api/v1/entregas", json=_payload(db, _fund_program(db, user)))
    assert r.status_code == 409, r.text
    body = r.json()
    assert set(body) == {"alert_id", "message", "support_type", "support_type_label", "document_masked", "options"}
    assert body["message"] == "Esta persona ya recibió este tipo de apoyo."
    assert body["support_type_label"] == "Transferencia" and body["document_masked"] == "CC ****0101"
    assert body["options"] == ["cancel", "register"]
    for leak in ("Fundación Z", FUND_Z_FOLIO, MARIA_DOC):
        assert leak not in r.text
    alert = db.get(DuplicateAlert, uuid.UUID(body["alert_id"]))
    assert alert.decision == "pending" and alert.entity_id == user.entity_id
    assert alert.previous_delivery_id == db.scalars(select(Delivery.id).where(Delivery.folio == FUND_Z_FOLIO)).one()
    assert _count(db, Delivery, Delivery.person_key == pk) == deliveries_before
    assert _summary(ctx)["pending_duplicate_alerts"] == before["pending_duplicate_alerts"] + 1

    # Reintentar sin decidir reutiliza la misma alerta.
    again = ctx["client"].post("/api/v1/entregas", json=_payload(db, _fund_program(db, user)))
    assert again.status_code == 409 and again.json()["alert_id"] == body["alert_id"]

    # Paso 5: «Cancelar» → no hay entrega nueva y «Duplicados evitados» sube en 1.
    c = ctx["client"].post(f"/api/v1/alertas-duplicado/{body['alert_id']}/cancelar")
    assert c.status_code == 200, c.text
    assert c.json()["decision"] == "cancelled" and c.json()["decision_label"] == "Cancelada (duplicado evitado)"
    after = _summary(ctx)
    assert after["duplicates_avoided"] == before["duplicates_avoided"] + 1
    assert after["deliveries"] == before["deliveries"]
    assert _count(db, Delivery, Delivery.person_key == pk) == deliveries_before
    assert ctx["client"].post(f"/api/v1/alertas-duplicado/{body['alert_id']}/cancelar").status_code == 409
    assert _count(db, AuditLog, AuditLog.action == "decide_duplicate_alert",
                  AuditLog.record_id == body["alert_id"]) == 1

    # Paso 6 (con un tipo que María no tiene: kit humanitario) → 201 sin alerta.
    kit = _kit_program(db, user)
    r = ctx["client"].post("/api/v1/entregas", json=_payload(
        db, kit, support_type="humanitarian_kit", amount_cop=350_000,
        details={"contents": "Mercado familiar y kit de aseo"}))
    assert r.status_code == 201, r.text
    created = r.json()
    assert created["folio"].startswith("ENT-2026-") and created["document_masked"] == "CC ****0101"
    assert created["support_type_label"] == "Kit humanitario" and created["status_label"] == "Registrada"
    assert created["legal_basis"] == "A" and created["agreement_number"] == "045-2026"
    assert created["legal_header"].startswith("Fundación Ejemplo · Encargada de la Alcaldía de Pereira")
    assert created["municipality_name"] == "Pereira" and created["department_name"] == "Risaralda"
    assert created["comuna_name"] == "Centro" and created["zone_label"] == "Urbana"
    assert MARIA_DOC not in r.text
    delivery = db.scalars(select(Delivery).where(Delivery.folio == created["folio"])).one()
    assert delivery.registered_by_user_id == user.id and delivery.agreement_id is not None
    assert delivery.status == "active" and delivery.person_key == pk
    assert _count(db, AuditLog, AuditLog.action == "create_delivery", AuditLog.record_id == created["folio"]) == 1
    assert _summary(ctx)["deliveries"] == before["deliveries"] + 1


def test_register_anyway_with_justification(ctx, db):
    program = _fund_program(db, ctx["user"])
    alert_id = ctx["client"].post("/api/v1/entregas", json=_payload(db, program)).json()["alert_id"]

    for blank in ("", "   "):
        bad = ctx["client"].post("/api/v1/entregas", json=_payload(db, program, duplicate_resolution={
            "alert_id": alert_id, "action": "register", "justification": blank}))
        assert bad.status_code == 422, bad.text
    assert db.get(DuplicateAlert, uuid.UUID(alert_id)).decision == "pending"

    r = ctx["client"].post("/api/v1/entregas", json=_payload(db, program, duplicate_resolution={
        "alert_id": alert_id, "action": "register",
        "justification": "Segundo desembolso aprobado por comité del 30/10/2026"}))
    assert r.status_code == 201, r.text
    assert r.json()["duplicate_justification"].startswith("Segundo desembolso")
    alert = db.get(DuplicateAlert, uuid.UUID(alert_id))
    db.refresh(alert)
    assert alert.decision == "registered_justified" and alert.decided_by == ctx["user"].id
    assert alert.attempted_delivery_id == db.scalars(
        select(Delivery.id).where(Delivery.folio == r.json()["folio"])).one()
    # La alerta ya se resolvió: no se puede volver a usar.
    again = ctx["client"].post("/api/v1/entregas", json=_payload(db, program, duplicate_resolution={
        "alert_id": alert_id, "action": "register", "justification": "Otra vez"}))
    assert again.status_code == 409


def test_new_person_without_duplicate(ctx, db):
    doc = "9900007001"
    r = ctx["client"].post("/api/v1/entregas", json=_payload(db, _fund_program(db, ctx["user"]), doc_number=doc))
    assert r.status_code == 201, r.text
    assert r.json()["document_masked"] == "CC ****7001"
    person = db.get(Person, crypto.person_key("CC", doc))
    assert person is not None and person.is_registered is False and person.doc_last4 == "7001"


def test_validation_rules(ctx, db):
    program = _fund_program(db, ctx["user"])
    # Convenio fuera de alcance: Manizales.
    r = ctx["client"].post("/api/v1/entregas", json=_payload(
        db, program, doc_number="9900007002", municipality_code="17001",
        comuna_id=str(_comuna(db, "17001").id)))
    assert r.status_code == 422 and "convenio" in r.json()["detail"]
    # Fecha antes del sismo, valor 0 y faltan datos de la transferencia.
    r = ctx["client"].post("/api/v1/entregas", json=_payload(
        db, program, doc_number="9900007003", delivered_at="2026-07-01", amount_cop=0, details={}))
    detail = r.json()["detail"]
    assert r.status_code == 422 and "sismo" in detail and "mayor que cero" in detail and "transacción" in detail
    # Comuna de otro municipio.
    r = ctx["client"].post("/api/v1/entregas", json=_payload(
        db, program, doc_number="9900007004", comuna_id=str(_comuna(db, "17001").id)))
    assert r.status_code == 422 and "comuna" in r.json()["detail"]
    # Tipo que el programa no entrega.
    r = ctx["client"].post("/api/v1/entregas", json=_payload(
        db, program, doc_number="9900007005", support_type="working_capital", details={"intended_use": "Mercancía"}))
    assert r.status_code == 422 and "no entrega capital de trabajo" in r.json()["detail"]


def test_details_rules():
    assert details_errors("rent", {"monthly_amount_cop": 400000, "months": 3})[1] == []
    assert len(details_errors("credit", {})[1]) == 3
    clean, errors = details_errors("transfer", {"medium": "bank", "transaction_number": "1", "nombre": "María"})
    assert errors == [] and clean == {"medium": "bank", "transaction_number": "1"}


def test_entities_are_isolated_and_view_log(ctx, db):
    program = _fund_program(db, ctx["user"])
    alert_id = ctx["client"].post("/api/v1/entregas", json=_payload(db, program)).json()["alert_id"]

    # La Fundación Ejemplo no ve entregas de otras entidades.
    assert ctx["client"].get(f"/api/v1/entregas/{ALCALDIA_FOLIO}").status_code == 404
    assert ctx["client"].get(f"/api/v1/entregas/{FUND_Z_FOLIO}").status_code == 404

    # La Alcaldía no puede decidir la alerta de la Fundación ni usar su programa.
    ctx["user"] = _user(db, "funcionario.pereira@demo.gov.co")
    r = ctx["client"].post(f"/api/v1/alertas-duplicado/{alert_id}/cancelar")
    assert r.status_code == 404 and r.json()["detail"] == "No encontramos esa alerta de duplicado en su entidad."
    assert ctx["client"].post("/api/v1/entregas", json=_payload(db, program, doc_number="9900007006")).status_code == 404

    # Lista y detalle de la Alcaldía; el detalle queda en view_log.
    page = ctx["client"].get("/api/v1/entregas", params={"support_type": "working_capital", "limit": 5})
    assert page.status_code == 200, page.text
    body = page.json()
    assert body["limit"] == 5 and body["total"] >= 1 and len(body["items"]) <= 5
    assert all(i["support_type"] == "working_capital" for i in body["items"])
    assert all(i["document_masked"].startswith(("CC ****", "CE ****", "PPT ****", "PEP ****")) for i in body["items"])

    views = _count(db, ViewLog, ViewLog.record_id == ALCALDIA_FOLIO, ViewLog.user_id == ctx["user"].id)
    d = ctx["client"].get(f"/api/v1/entregas/{ALCALDIA_FOLIO}")
    assert d.status_code == 200, d.text
    assert d.json()["document_masked"] == "CC ****0101" and d.json()["legal_header"] == "Alcaldía de Pereira · Entidad pública"
    log = db.scalars(select(ViewLog).where(ViewLog.record_id == ALCALDIA_FOLIO, ViewLog.user_id == ctx["user"].id)
                     .order_by(ViewLog.id.desc())).first()
    assert _count(db, ViewLog, ViewLog.record_id == ALCALDIA_FOLIO, ViewLog.user_id == ctx["user"].id) == views + 1
    assert log.record_table == "delivery" and log.role == "entity_operator" and log.entity_id == ctx["user"].entity_id


def test_requires_entity_role(ctx, db):
    ctx["user"] = _user(db, "control@demo.gov.co")
    assert ctx["client"].get("/api/v1/mi-entidad").status_code == 403
    assert ctx["client"].get("/api/v1/entregas").status_code == 403
