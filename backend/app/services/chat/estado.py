"""Estado de la conversación firmado con HMAC_SECRET.

El servidor no guarda la conversación: cada respuesta devuelve el estado (nodo, campos anotados)
y el frontend lo reenvía en el turno siguiente. La firma impide que alguien lo altere a mano.
No lleva cédula, fecha de expedición ni celular: esos datos nunca pasan por el chat.
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import json

from app.core.config import settings

_DEV_SECRET = "empatia-chat-dev"  # solo si HMAC_SECRET está vacío (desarrollo local)


def _key() -> bytes:
    return (settings.HMAC_SECRET or _DEV_SECRET).encode()


def firmar(data: dict) -> str:
    raw = json.dumps(data, ensure_ascii=False, separators=(",", ":"), sort_keys=True).encode()
    body = base64.urlsafe_b64encode(raw).decode().rstrip("=")
    sig = hmac.new(_key(), body.encode(), hashlib.sha256).hexdigest()[:32]
    return f"{body}.{sig}"


def leer(token: str | None) -> dict | None:
    """Devuelve el estado si la firma es válida; None si falta o fue alterado."""
    if not token or "." not in token:
        return None
    body, sig = token.rsplit(".", 1)
    good = hmac.new(_key(), body.encode(), hashlib.sha256).hexdigest()[:32]
    if not hmac.compare_digest(sig, good):
        return None
    try:
        return json.loads(base64.urlsafe_b64decode(body + "=" * (-len(body) % 4)))
    except (ValueError, json.JSONDecodeError):
        return None
