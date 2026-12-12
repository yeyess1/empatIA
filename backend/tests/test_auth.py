"""Auth con JWT ES256 firmado por una clave generada en el test y JWKS mockeado (sin llamar a Supabase).

La BD se reemplaza por un stub: get_current_user solo hace db.get(AppUser, id).
"""

import json
import time
import uuid

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi import Depends, FastAPI
from fastapi.testclient import TestClient

from app.api.deps import get_current_user, get_db, require_roles
from app.core import auth
from app.core.config import settings
from app.models import AppUser

SUPABASE_URL = "https://test-ref.supabase.co"
KID = "test-kid"

PRIVATE_KEY = ec.generate_private_key(ec.SECP256R1())
OTHER_KEY = ec.generate_private_key(ec.SECP256R1())


def _jwks() -> dict:
    jwk = json.loads(jwt.algorithms.ECAlgorithm.to_jwk(PRIVATE_KEY.public_key()))
    jwk.update({"kid": KID, "alg": "ES256", "use": "sig"})
    return {"keys": [jwk]}


def make_token(sub, *, key=PRIVATE_KEY, kid=KID, aud="authenticated", exp_delta=3600, iss=None) -> str:
    now = int(time.time())
    claims = {
        "sub": str(sub),
        "aud": aud,
        "iss": iss or f"{SUPABASE_URL}/auth/v1",
        "iat": now,
        "exp": now + exp_delta,
        "role": "authenticated",
    }
    return jwt.encode(claims, key, algorithm="ES256", headers={"kid": kid})


OPERATOR = AppUser(id=uuid.uuid4(), email="test_operadora@alcaldia.gov.co", role="entity_operator", active=True)
VIEWER = AppUser(id=uuid.uuid4(), email="test_consulta@alcaldia.gov.co", role="entity_viewer", active=True)
INACTIVE = AppUser(id=uuid.uuid4(), email="test_inactivo@alcaldia.gov.co", role="entity_admin", active=False)
USERS = {u.id: u for u in (OPERATOR, VIEWER, INACTIVE)}


class FakeDB:
    def get(self, model, pk):
        assert model is AppUser
        return USERS.get(pk)


app = FastAPI()


@app.get("/me")
def me(user: AppUser = Depends(get_current_user)):
    return {"email": user.email, "role": user.role}


@app.get("/operar")
def operar(user: AppUser = Depends(require_roles("entity_operator", "entity_admin"))):
    return {"ok": True}


app.dependency_overrides[get_db] = lambda: FakeDB()
client = TestClient(app)


@pytest.fixture(autouse=True)
def mock_jwks(monkeypatch):
    calls = {"n": 0}

    def fake_fetch():
        calls["n"] += 1
        return _jwks()

    monkeypatch.setattr(settings, "SUPABASE_URL", SUPABASE_URL)
    monkeypatch.setattr(auth, "fetch_jwks", fake_fetch)
    auth.clear_jwks_cache()
    yield calls
    auth.clear_jwks_cache()


def _get(path, token=None):
    headers = {"Authorization": f"Bearer {token}"} if token else {}
    return client.get(path, headers=headers)


def test_valid_token_returns_user(mock_jwks):
    r = _get("/me", make_token(OPERATOR.id))
    assert r.status_code == 200
    assert r.json() == {"email": OPERATOR.email, "role": "entity_operator"}
    _get("/me", make_token(OPERATOR.id))
    assert mock_jwks["n"] == 1  # JWKS en caché


def test_missing_token_401():
    r = _get("/me")
    assert r.status_code == 401
    assert r.headers["www-authenticate"] == "Bearer"
    assert "iniciar sesión" in r.json()["detail"]


@pytest.mark.parametrize(
    "token",
    [
        "no-es-un-jwt",
        make_token(OPERATOR.id, key=OTHER_KEY),  # firma de otra clave
        make_token(OPERATOR.id, exp_delta=-60),  # expirado
        make_token(OPERATOR.id, aud="anon"),  # audiencia incorrecta
        make_token(OPERATOR.id, iss="https://otro.supabase.co/auth/v1"),  # emisor incorrecto
        make_token(OPERATOR.id, kid="desconocido"),  # kid desconocido
        make_token("no-uuid"),
    ],
)
def test_invalid_tokens_401(token):
    r = _get("/me", token)
    assert r.status_code == 401
    assert isinstance(r.json()["detail"], str)


def test_hs256_token_rejected():
    token = jwt.encode(
        {"sub": str(OPERATOR.id), "aud": "authenticated", "exp": int(time.time()) + 60},
        "secreto-compartido-de-al-menos-32-bytes!!",
        algorithm="HS256",
    )
    assert _get("/me", token).status_code == 401


def test_unknown_kid_refreshes_jwks_once(mock_jwks):
    _get("/me", make_token(OPERATOR.id, kid="desconocido"))
    assert mock_jwks["n"] == 2  # carga inicial + un refresco


def test_unknown_or_inactive_user_403():
    r = _get("/me", make_token(uuid.uuid4()))
    assert r.status_code == 403
    assert "no está habilitado" in r.json()["detail"]
    r = _get("/me", make_token(INACTIVE.id))
    assert r.status_code == 403
    assert "inactivo" in r.json()["detail"]


def test_require_roles():
    assert _get("/operar", make_token(OPERATOR.id)).status_code == 200
    r = _get("/operar", make_token(VIEWER.id))
    assert r.status_code == 403
    assert r.json()["detail"] == "No tiene permisos para realizar esta acción."
    assert _get("/operar").status_code == 401


def test_require_roles_rejects_unknown_role():
    with pytest.raises(ValueError):
        require_roles("superusuario")
