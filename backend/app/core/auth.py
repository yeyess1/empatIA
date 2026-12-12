"""Validación del JWT de Supabase Auth con las claves públicas JWKS (ES256).

La caché del JWKS es por proceso y con TTL: son claves públicas, no estado de negocio (permitido
por AGENTS.md §13). Si llega un `kid` desconocido se refresca una vez (rotación de claves).
"""

import json
import threading
import time
import urllib.request
from typing import Any

import jwt
from jwt import PyJWKSet

from app.core.config import settings

ALGORITHMS = ["ES256"]
AUDIENCE = "authenticated"
JWKS_TTL_SECONDS = 600
JWKS_TIMEOUT_SECONDS = 5


class AuthError(Exception):
    """Token ausente, inválido o expirado. `message` va al usuario (español)."""

    def __init__(self, message: str = "Token inválido o expirado."):
        super().__init__(message)
        self.message = message


_jwks_cache: dict[str, Any] = {"jwks": None, "fetched_at": 0.0}
_jwks_lock = threading.Lock()


def jwks_url() -> str:
    return f"{settings.SUPABASE_URL.rstrip('/')}/auth/v1/.well-known/jwks.json"


def issuer() -> str:
    return f"{settings.SUPABASE_URL.rstrip('/')}/auth/v1"


def fetch_jwks() -> dict[str, Any]:
    """Descarga el JWKS del proyecto (los tests lo reemplazan con monkeypatch)."""
    if not settings.SUPABASE_URL:
        raise AuthError("La autenticación no está configurada (falta SUPABASE_URL).")
    req = urllib.request.Request(jwks_url(), headers={"Accept": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=JWKS_TIMEOUT_SECONDS) as resp:  # noqa: S310 (URL fija)
            return json.loads(resp.read().decode("utf-8"))
    except Exception as exc:  # red, JSON inválido, etc.
        raise AuthError("No se pudieron obtener las claves de autenticación. Intente de nuevo.") from exc


def get_jwks(force_refresh: bool = False) -> PyJWKSet:
    with _jwks_lock:
        fresh = time.monotonic() - _jwks_cache["fetched_at"] < JWKS_TTL_SECONDS
        if _jwks_cache["jwks"] is None or not fresh or force_refresh:
            _jwks_cache["jwks"] = PyJWKSet.from_dict(fetch_jwks())
            _jwks_cache["fetched_at"] = time.monotonic()
        return _jwks_cache["jwks"]


def clear_jwks_cache() -> None:
    with _jwks_lock:
        _jwks_cache["jwks"] = None
        _jwks_cache["fetched_at"] = 0.0


def _signing_key(kid: str | None):
    for refresh in (False, True):
        jwks = get_jwks(force_refresh=refresh)
        for key in jwks.keys:
            if kid is None or key.key_id == kid:
                return key.key
    raise AuthError("Token firmado con una clave desconocida.")


def decode_token(token: str) -> dict[str, Any]:
    """Valida firma, expiración, audiencia y emisor. Devuelve los claims."""
    try:
        header = jwt.get_unverified_header(token)
    except jwt.PyJWTError as exc:
        raise AuthError("Token mal formado.") from exc
    if header.get("alg") not in ALGORITHMS:
        raise AuthError("Algoritmo de firma no permitido.")
    key = _signing_key(header.get("kid"))
    try:
        claims = jwt.decode(
            token,
            key,
            algorithms=ALGORITHMS,
            audience=AUDIENCE,
            issuer=issuer(),
            options={"require": ["exp", "sub", "aud"]},
        )
    except jwt.ExpiredSignatureError as exc:
        raise AuthError("La sesión expiró. Inicie sesión de nuevo.") from exc
    except jwt.PyJWTError as exc:
        raise AuthError("Token inválido.") from exc
    return claims
