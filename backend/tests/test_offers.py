"""Publicación de ofertas (Flujo 11) contra la BD real, en una transacción revertida (no deja filas)."""

from datetime import date

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, get_db
from app.db.session import engine
from app.main import app
from app.models import AppUser, Comuna
from app.services import requests as requests_svc

PEREIRA = "66001"
NAME = "test_Capital de trabajo Centro y Cuba"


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
    user = db.scalars(select(AppUser).where(AppUser.email == "funcionario.pereira@demo.gov.co")).one()
    app.dependency_overrides[get_db] = lambda: db
    app.dependency_overrides[get_current_user] = lambda: user
    try:
        yield TestClient(app)
    finally:
        app.dependency_overrides.clear()


def test_alcaldia_publica_oferta_y_aparece_en_programas(client, db, monkeypatch):
    comunas = {c.name: c.id for c in db.scalars(
        select(Comuna).where(Comuna.municipality_code == PEREIRA, Comuna.name.in_(["Centro", "Cuba"])))}
    res = client.post("/api/v1/ofertas", json={
        "name": NAME, "support_type": "working_capital", "amount_per_person_cop": 1_200_000, "slots": 200,
        "municipality_code": PEREIRA, "comuna_ids": [str(comunas["Centro"]), str(comunas["Cuba"])],
        "valid_from": "2026-12-15", "valid_to": "2027-01-31",
    })
    assert res.status_code == 201, res.text
    offer = res.json()
    assert offer["slots"] == 200 and offer["is_open"]
    assert {c["name"] for c in offer["comunas"]} == {"Centro", "Cuba"}
    assert offer["budget_cop"] == 240_000_000

    assert any(o["id"] == offer["id"] for o in client.get("/api/v1/ofertas").json())

    # Abre el 15/12/2026: se consulta /programas como si ya fuera el 16.
    monkeypatch.setattr(requests_svc, "today_colombia", lambda: date(2026, 12, 16))
    programas = client.get("/api/v1/programas", params={"municipio": PEREIRA}).json()
    assert any(p["id"] == offer["id"] for p in programas)

    res = client.patch(f"/api/v1/ofertas/{offer['id']}", json={"slots": 250})
    assert res.status_code == 200 and res.json()["slots"] == 250

    sug = client.get(f"/api/v1/ofertas/{offer['id']}/sugerencias")
    assert sug.status_code == 200, sug.text
    for s in sug.json()["suggestions"]:
        assert s["document_masked"].count("*") == 4 and s["comuna"]["name"] in ("Centro", "Cuba")
