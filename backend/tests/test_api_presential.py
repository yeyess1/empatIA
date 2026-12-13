"""Puntos de atención presencial (API) contra la BD real, solo lectura en una transacción revertida."""

import uuid

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, get_db
from app.db.session import engine
from app.main import app
from app.models import AppUser

OPERATOR = AppUser(id=uuid.uuid4(), email="test_operadora@alcaldia.gov.co", role="entity_operator", active=True)
CITIZEN = AppUser(id=uuid.uuid4(), email="test_control@contraloria.gov.co", role="control", active=True)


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
def as_user(db):
    def _login(user):
        app.dependency_overrides[get_db] = lambda: db
        app.dependency_overrides[get_current_user] = lambda: user
        return TestClient(app)

    yield _login
    app.dependency_overrides.clear()


def test_departamentos(as_user):
    res = as_user(OPERATOR).get("/api/v1/atencion-presencial/departamentos")
    assert res.status_code == 200, res.text
    deps = res.json()
    assert any(d["department_name"] == "RISARALDA" for d in deps)
    assert set(deps[0]) == {"department_name", "municipalities", "mentions"}


def test_optimizar_risaralda_3_puntos(as_user):
    res = as_user(OPERATOR).post("/api/v1/atencion-presencial/optimizar",
                                 json={"department_name": "RISARALDA", "points": 3})
    assert res.status_code == 200, res.text
    fc = res.json()
    assert fc["type"] == "FeatureCollection"
    pts = [f for f in fc["features"] if f["properties"]["kind"] == "service_point"]
    munis = [f for f in fc["features"] if f["properties"]["kind"] == "municipality"]
    assert len(pts) == 3 and munis
    assert fc["summary"]["points_used"] == 3 and fc["summary"]["department_name"] == "RISARALDA"
    assert pts[0]["geometry"]["type"] == "Point" and len(pts[0]["geometry"]["coordinates"]) == 2


def test_departamento_desconocido_404(as_user):
    res = as_user(OPERATOR).post("/api/v1/atencion-presencial/optimizar",
                                 json={"department_name": "ATLÁNTIDA", "points": 2})
    assert res.status_code == 404
    assert "No hay datos de conectividad" in res.json()["detail"]


def test_points_fuera_de_rango_422(as_user):
    res = as_user(OPERATOR).post("/api/v1/atencion-presencial/optimizar",
                                 json={"department_name": "RISARALDA", "points": 11})
    assert res.status_code == 422


def test_auth():
    assert TestClient(app).get("/api/v1/atencion-presencial/departamentos").status_code == 401


def test_rol_ciudadano_403(as_user):
    assert as_user(CITIZEN).get("/api/v1/atencion-presencial/departamentos").status_code == 403
