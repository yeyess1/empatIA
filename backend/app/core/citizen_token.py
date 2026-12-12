"""Token de sesión ciudadana (consulta sin cuenta, «Mi espacio»): JWT HS256 de 15 minutos.

La clave se deriva de HMAC_SECRET con la etiqueta "citizen-session" (HMAC-SHA256), así no hace
falta otra variable de entorno y no se reutiliza el secreto de los seudónimos tal cual.
`sub` = person_key (seudónimo HMAC, no reversible sin HMAC_SECRET). Sin estado en servidor.
"""

import hashlib
import hmac
from datetime import UTC, datetime, timedelta
from typing import Any

import jwt

from app.core.config import settings

ALGORITHM = "HS256"
AUDIENCE = "empatia-citizen"
ISSUER = "empatia-api"
TOKEN_TYPE = "citizen"
TTL = timedelta(minutes=15)


class CitizenTokenError(Exception):
    """Token ciudadano ausente, inválido o vencido. `message` va al usuario (español)."""

    def __init__(self, message: str = "Tu sesión no es válida. Vuelve a consultar con tu documento."):
        super().__init__(message)
        self.message = message


def _signing_key() -> bytes:
    if not settings.HMAC_SECRET:
        raise RuntimeError("Falta HMAC_SECRET en la configuración del backend.")
    return hmac.new(settings.HMAC_SECRET.encode("utf-8"), b"citizen-session", hashlib.sha256).digest()


def issue_citizen_token(person_key: str, *, now: datetime | None = None) -> tuple[str, datetime]:
    """Devuelve (token, vence_en). `now` solo para pruebas (p. ej. emitir un token ya vencido)."""
    issued = now or datetime.now(UTC)
    expires = issued + TTL
    claims = {
        "sub": person_key,
        "typ": TOKEN_TYPE,
        "aud": AUDIENCE,
        "iss": ISSUER,
        "iat": int(issued.timestamp()),
        "exp": int(expires.timestamp()),
    }
    return jwt.encode(claims, _signing_key(), algorithm=ALGORITHM), expires


def decode_citizen_token(token: str) -> dict[str, Any]:
    """Valida firma, vencimiento, audiencia, emisor y tipo. Devuelve los claims."""
    try:
        claims = jwt.decode(
            token,
            _signing_key(),
            algorithms=[ALGORITHM],
            audience=AUDIENCE,
            issuer=ISSUER,
            options={"require": ["exp", "sub", "aud", "iss"]},
        )
    except jwt.ExpiredSignatureError as exc:
        raise CitizenTokenError("Tu sesión expiró. Vuelve a consultar con tu documento.") from exc
    except jwt.PyJWTError as exc:
        raise CitizenTokenError() from exc
    if claims.get("typ") != TOKEN_TYPE or not claims.get("sub"):
        raise CitizenTokenError()
    return claims
