"""Carga masiva por CSV (Flujo 8) contra la BD real, en una transacción que se revierte (base compartida).

Usa los usuarios demo sembrados (Alcaldía de Pereira y Fundación Ejemplo, convenio 045-2026) con
override de get_current_user. Las cédulas de prueba usan el rango 99000xxxxx para no chocar con la semilla.
Nota: las secuencias de folios (LOTE/ENT) avanzan aunque la transacción se revierta.
"""

import uuid
from datetime import date

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, get_db
from app.core import crypto
from app.db.session import engine
from app.main import app
from app.models import AppUser, Batch, Comuna, Delivery, DuplicateAlert, Entity, Person, Program
from app.services import batches as svc

PEREIRA_NIT = "891480999-3"
FUND_EJEMPLO_NIT = "900845123-9"
PROGRAM_CAPITAL = "Reactívate Pereira – Capital de trabajo"

HEADER = ("TIPO DOC;CEDULA;Fecha expedición;Tipo de apoyo;Valor;Fecha de entrega;Municipio;Zona;"
          "Comuna;Barrio;Comprobante;Programa")
ROWS = [
    "CC;9900000101;15/03/2005;Capital de trabajo;1.500.000;15/09/2026;Pereira;Urbana;Centro;Lago Uribe;RC-0001;",
    "C.C.;0099000202;;capital de trabajo;$ 2.000.000;2026-10-01;66001;urbano;Cuba;Villa del Prado;RC-0002;",
    "CC;99.000.303;;Capital de trabajo;800000;20/10/2026;Pereira;Rural;Comuna inventada;La Florida;RC-0003;",
    "CC;9900000404;;Kit humanitario;350.000;12/08/2026;Pereira;Urbana;Río Otún;San Judas;RC-0004;"
    "Kit humanitario de emergencia Pereira",
    "CC;9,90E+09;;Capital de trabajo;1.000.000;15/09/2026;Pereira;Urbana;Centro;;RC-0005;",  # error
    "CC;9900000606;;Capital de trabajo;0;05/07/2026;Pereira;Urbana;Boston;;RC-0006;",  # 2 errores
    "CC;9900000707;;Capital de trabajo;1.200.000;01/11/2026;Pereira;Urbana;Boston;;RC-0007;",  # dup BD
    "CC;9900000808;;Capital de trabajo;1.000.000;02/11/2026;Pereira;Urbana;El Jardín;;RC-0008;",
    "CC;9.900.000.101;;Capital de trabajo;1.500.000;16/09/2026;Pereira;Urbana;Centro;;RC-0009;",  # dup archivo (fila 2)
    "CC;9900001010;;Capital de trabajo;900.000;03/11/2026;Pereira;Urbana;Universidad;;RC-0010;",
    "C.E.;E-990011;;Capital de trabajo;1.000.000;04/11/2026;Pereira;Urbana;Villavicencio;;RC-0011;",
    "CC;9900001212;;Capital de trabajo;1.100.000;05/11/2026;Pereira;Rural;;Morelia;RC-0012;",  # sin comuna
]
CSV_LATIN1 = ("\r\n".join([HEADER, *ROWS]) + "\r\n").encode("latin-1")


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


def _user(db, nit) -> AppUser:
    entity = db.scalars(select(Entity).where(Entity.nit == nit)).one()
    return db.scalars(
        select(AppUser).where(AppUser.entity_id == entity.id, AppUser.role == "entity_operator")
    ).first()


@pytest.fixture
def ctx(db):
    """Cliente con la BD de prueba; ctx['user'] decide quién hace la petición."""
    state = {"user": _user(db, PEREIRA_NIT)}
    app.dependency_overrides[get_db] = lambda: db
    app.dependency_overrides[get_current_user] = lambda: state["user"]
    state["client"] = TestClient(app)
    try:
        yield state
    finally:
        app.dependency_overrides.clear()


def _program(db, name) -> Program:
    return db.scalars(select(Program).where(Program.name == name)).one()


def _existing_delivery(db, doc: str, support_type: str) -> Delivery:
    """Entrega previa de la Fundación Ejemplo (otra entidad) para provocar el duplicado contra la BD."""
    pk = crypto.person_key("CC", doc)
    db.execute(pg_insert(Person).values(person_key=pk, doc_type="CC", doc_last4=doc[-4:], is_synthetic=True)
               .on_conflict_do_nothing())
    fund = db.scalars(select(Entity).where(Entity.nit == FUND_EJEMPLO_NIT)).one()
    program = db.scalars(select(Program).where(Program.entity_id == fund.id)).first()
    comuna = db.scalars(select(Comuna).where(Comuna.municipality_code == "66001")).first()
    delivery = Delivery(
        id=uuid.uuid4(), folio=f"test_ENT-{uuid.uuid4().hex[:10]}", person_key=pk,
        beneficiary_kind="natural_person", entity_id=fund.id, program_id=program.id,
        support_type=support_type, amount_cop=500_000, delivered_at=date(2026, 9, 20),
        municipality_code="66001", zone="urban", comuna_id=comuna.id, legal_basis="A",
        status="active", is_synthetic=True,
    )
    db.add(delivery)
    db.flush()
    return delivery


def _upload(ctx, db, content=CSV_LATIN1, program=PROGRAM_CAPITAL, headers=None, filename="lote.csv"):
    data = {"program_id": str(_program(db, program).id)} if program else {}
    return ctx["client"].post(
        "/api/v1/lotes", files={"archivo": (filename, content, "text/csv")}, data=data, headers=headers or {},
    )


# --- Funciones puras -------------------------------------------------------------------------


def test_suggest_mapping_by_similar_names():
    mapping = svc.suggest_mapping(
        ["Nro documento", "Tipo de apoyo", "Monto", "Fecha", "Municipio", "Zona", "Barrio/Vereda", "Observaciones"]
    )
    assert mapping["numero_documento"] == "Nro documento"
    assert mapping["tipo_apoyo"] == "Tipo de apoyo"
    assert mapping["valor"] == "Monto"
    assert mapping["fecha_entrega"] == "Fecha"
    assert mapping["barrio"] == "Barrio/Vereda"
    assert mapping["comuna"] is None
    assert "Observaciones" not in mapping.values()
    assert svc.suggest_mapping(["CEDULA"])["numero_documento"] == "CEDULA"


def test_parse_csv_detects_encoding_and_separator():
    parsed = svc.parse_csv(CSV_LATIN1)
    assert (parsed.encoding, parsed.delimiter) == ("latin-1", ";")
    assert len(parsed.rows) == 12 and parsed.rows[0][0] == 2
    assert parsed.rows[1][1]["CEDULA"] == "0099000202"  # texto: conserva el cero inicial
    assert parsed.rows[3][1]["Comuna"] == "Río Otún"

    bom = svc.parse_csv("﻿cedula,valor\n0012345,\"1.000.000\"\n".encode("utf-8"))
    assert (bom.encoding, bom.delimiter, bom.headers) == ("utf-8-sig", ",", ["cedula", "valor"])
    assert svc.parse_amount("$ 1.000.000") == 1_000_000 and svc.parse_amount("1.000.000,00") == 1_000_000


# --- Endpoints -------------------------------------------------------------------------------


def test_upload_preview_and_confirm(ctx, db):
    _existing_delivery(db, "9900000707", "working_capital")

    r = _upload(ctx, db)
    assert r.status_code == 201, r.text
    body = r.json()
    assert body["folio"].startswith("LOTE-2026-") and body["status"] == "previewed"
    assert body["totals"] == {"total": 12, "ok": 8, "error": 2, "duplicate": 2}
    assert body["file"]["encoding"] == "latin-1" and body["file"]["delimiter"] == ";"
    assert body["column_mapping"]["numero_documento"] == "CEDULA"
    assert body["column_mapping"]["tipo_documento"] == "TIPO DOC"
    assert body["column_mapping"]["fecha_expedicion"] == "Fecha expedición"

    errors = {e["row"]: e for e in body["error_rows"]}
    assert set(errors) == {6, 7}
    assert "notación científica" in errors[6]["messages"][0]
    assert len(errors[7]["messages"]) == 2  # valor 0 y fecha antes del sismo

    dups = {d["row"]: d for d in body["duplicate_rows"]}
    assert set(dups) == {8, 10}
    assert dups[8]["source"] == "db" and dups[8]["previous_folio"] is None  # es de otra entidad
    assert dups[8]["reason"] == "Esta persona ya recibió este tipo de apoyo."
    assert dups[8]["document_masked"] == "CC ****0707"
    assert dups[10]["source"] == "file" and dups[10]["first_row"] == 2
    assert dups[10]["document_masked"] == "CC ****0101"
    for doc in ("9900000101", "0099000202", "9900000707"):
        assert doc not in r.text

    # rows_preview: solo HMAC y últimos 4; cero inicial respetado; comuna asignada si falta.
    batch = db.get(Batch, uuid.UUID(body["id"]))
    rows = {row["row"]: row for row in batch.rows_preview}
    assert rows[3]["person_key"] == crypto.person_key("CC", "0099000202") != crypto.person_key("CC", "99000202")
    assert rows[3]["last4"] == "0202"
    assert rows[12]["doc_type"] == "CE"
    assert rows[13]["comuna_id"] and rows[4]["comuna_id"]
    assert rows[2]["issue_date_hmac"]
    assert "9900000101" not in str(batch.rows_preview)

    # Informe de errores descargable, sin cédulas en claro.
    csv_resp = ctx["client"].get(f"/api/v1/lotes/{body['id']}/errores.csv")
    assert csv_resp.status_code == 200 and csv_resp.headers["content-type"].startswith("text/csv")
    assert "Con errores" in csv_resp.text and "Posible duplicado" in csv_resp.text
    assert "9900000606" not in csv_resp.text

    # Registrar un duplicado sin justificación no se permite.
    bad = ctx["client"].post(f"/api/v1/lotes/{body['id']}/confirmar",
                             json={"decisions": [{"row": 8, "action": "register"}]})
    assert bad.status_code == 422 and "justificación" in bad.json()["detail"]

    decisions = {"decisions": [
        {"row": 8, "action": "register", "justification": "Segundo desembolso aprobado por comité del 30/10/2026"},
        {"row": 10, "action": "exclude"},
    ]}
    c = ctx["client"].post(f"/api/v1/lotes/{body['id']}/confirmar", json=decisions)
    assert c.status_code == 200, c.text
    confirmed = c.json()
    assert confirmed["status"] == "confirmed" and confirmed["confirmed_at"]
    assert confirmed["confirmation"] == {"deliveries_created": 9, "duplicates_registered": 1,
                                         "duplicates_excluded": 1}

    batch_id = uuid.UUID(body["id"])
    deliveries = db.scalars(select(Delivery).where(Delivery.batch_id == batch_id)).all()
    assert len(deliveries) == 9
    assert {d.legal_basis for d in deliveries} == {"public"}
    assert all(d.registered_by_user_id == ctx["user"].id and d.status == "active" for d in deliveries)

    alerts = {a.decision: a for a in db.scalars(select(DuplicateAlert).where(DuplicateAlert.batch_id == batch_id))}
    assert set(alerts) == {"registered_justified", "cancelled"}
    assert alerts["registered_justified"].attempted_delivery_id is not None
    assert alerts["registered_justified"].justification.startswith("Segundo desembolso")
    first_row_delivery = next(d for d in deliveries if d.person_key == crypto.person_key("CC", "9900000101"))
    assert alerts["cancelled"].previous_delivery_id == first_row_delivery.id
    assert alerts["cancelled"].attempted_delivery_id is None

    person = db.get(Person, crypto.person_key("CC", "9900000101"))
    assert person.is_registered is False and person.issue_date_hmac and person.doc_last4 == "0101"

    # Idempotente: confirmar otra vez no duplica nada.
    again = ctx["client"].post(f"/api/v1/lotes/{body['id']}/confirmar", json={"decisions": []})
    assert again.status_code == 200 and again.json()["confirmation"] == confirmed["confirmation"]
    assert db.scalar(select(func.count()).select_from(Delivery).where(Delivery.batch_id == batch_id)) == 9

    got = ctx["client"].get(f"/api/v1/lotes/{body['id']}")
    assert got.status_code == 200 and got.json()["status"] == "confirmed"


def test_idempotency_key_returns_same_batch(ctx, db):
    key = f"test_{uuid.uuid4().hex}"
    first = _upload(ctx, db, headers={"Idempotency-Key": key})
    second = _upload(ctx, db, headers={"Idempotency-Key": key})
    assert first.status_code == 201 and second.status_code == 200
    assert first.json()["id"] == second.json()["id"]


def test_entities_are_isolated(ctx, db):
    batch_id = _upload(ctx, db).json()["id"]
    ctx["user"] = _user(db, FUND_EJEMPLO_NIT)
    assert ctx["client"].get(f"/api/v1/lotes/{batch_id}").status_code == 404
    assert ctx["client"].get(f"/api/v1/lotes/{batch_id}/errores.csv").status_code == 404
    r = ctx["client"].post(f"/api/v1/lotes/{batch_id}/confirmar", json={"decisions": []})
    assert r.status_code == 404 and r.json()["detail"] == "No encontramos ese lote en su entidad."
    # Un programa de otra entidad tampoco se puede usar.
    assert _upload(ctx, db).status_code == 404


def test_route_a_requires_agreement_coverage(ctx, db):
    ctx["user"] = _user(db, FUND_EJEMPLO_NIT)
    fund = db.get(Entity, ctx["user"].entity_id)
    program = db.scalars(select(Program).where(Program.entity_id == fund.id)).first()
    content = (
        "Nro documento,Tipo de apoyo,Valor,Fecha de entrega,Municipio,Zona,Comuna\n"
        "9900002020,Transferencia,\"600.000\",20/09/2026,Pereira,Urbana,Centro\n"
        "9900002121,Transferencia,\"600.000\",12/08/2026,Pereira,Urbana,Cuba\n"  # antes del convenio
    ).encode("utf-8")
    r = _upload(ctx, db, content=content, program=program.name)
    assert r.status_code == 201, r.text
    body = r.json()
    assert body["totals"] == {"total": 2, "ok": 1, "error": 1, "duplicate": 0}
    assert "convenio" in body["error_rows"][0]["messages"][0]
    rows = db.get(Batch, uuid.UUID(body["id"])).rows_preview
    assert rows[0]["legal_basis"] == "A" and rows[0]["agreement_id"]


def test_missing_required_columns_and_excel(ctx, db):
    r = _upload(ctx, db, content="CEDULA;Valor\n9900000101;1000\n".encode("utf-8"))
    assert r.status_code == 422 and "Tipo de apoyo" in r.json()["detail"]
    r = _upload(ctx, db, content=b"PK\x03\x04xlsx", filename="lote.xlsx")
    assert r.status_code == 422 and ".csv" in r.json()["detail"]
