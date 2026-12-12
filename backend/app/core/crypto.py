"""Seudonimización y bóveda cifrada (docs/modelo-datos.md D7).

- `person_key`: HMAC-SHA256(HMAC_SECRET, "<doc_type>:<número normalizado>") en hex. Determinista:
  la misma cédula da siempre la misma clave, sin guardar la cédula en claro.
- `issue_date_hmac`: HMAC de la fecha de expedición ligado al person_key (la misma fecha en dos
  personas no produce el mismo valor).
- Bóveda: JSON de identidad cifrado con AES-256-GCM (ENCRYPTION_KEY, hex de 64) con el person_key
  como datos asociados, para que un ciphertext no pueda moverse a otra persona.
"""

import hashlib
import hmac
import json
import os
import re
from dataclasses import dataclass
from datetime import date
from typing import Any

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

from app.core.config import settings

DOC_TYPES = ("CC", "CE", "PPT", "PEP")
KEY_VERSION = 1
NONCE_BYTES = 12


class CryptoError(Exception):
    """Error de configuración o de descifrado de la bóveda."""


@dataclass(frozen=True)
class EncryptedIdentity:
    ciphertext: bytes
    nonce: bytes
    key_version: int = KEY_VERSION


# --- Normalización y seudónimos -------------------------------------------------------------


def normalize_doc_type(doc_type: str) -> str:
    value = (doc_type or "").strip().upper()
    if value not in DOC_TYPES:
        raise ValueError(f"Tipo de documento no válido: {doc_type!r}. Use uno de {', '.join(DOC_TYPES)}.")
    return value


def normalize_doc(doc_type: str, number: str) -> str:
    """Número de documento normalizado: CC solo dígitos; CE/PPT/PEP alfanumérico en mayúsculas."""
    dt = normalize_doc_type(doc_type)
    raw = str(number or "")
    value = re.sub(r"\D", "", raw) if dt == "CC" else re.sub(r"[^0-9A-Za-z]", "", raw).upper()
    if not value:
        raise ValueError("El número de documento está vacío o no es válido.")
    return value


def _hmac_secret() -> bytes:
    if not settings.HMAC_SECRET:
        raise CryptoError("Falta HMAC_SECRET en la configuración del backend.")
    return settings.HMAC_SECRET.encode("utf-8")


def _hmac_hex(message: str) -> str:
    return hmac.new(_hmac_secret(), message.encode("utf-8"), hashlib.sha256).hexdigest()


def person_key(doc_type: str, number: str) -> str:
    """Seudónimo estable de la persona (64 caracteres hex)."""
    dt = normalize_doc_type(doc_type)
    return _hmac_hex(f"{dt}:{normalize_doc(dt, number)}")


def issue_date_hmac(person_key: str, issue_date: date | str) -> str:
    """HMAC de la fecha de expedición ligado a la persona. Acepta `date` o texto ISO (AAAA-MM-DD)."""
    iso = issue_date.isoformat() if isinstance(issue_date, date) else date.fromisoformat(issue_date).isoformat()
    return _hmac_hex(f"issue_date:{person_key}:{iso}")


def last4(number: str) -> str:
    """Últimos 4 caracteres del documento normalizado (rellena con 0 a la izquierda si es corto)."""
    clean = re.sub(r"[^0-9A-Za-z]", "", str(number or "")).upper()
    if not clean:
        raise ValueError("El número de documento está vacío o no es válido.")
    return clean[-4:].rjust(4, "0")


def mask(doc_type: str, doc_last4: str) -> str:
    """Documento enmascarado para mostrar: `CC ****0101`."""
    return f"{doc_type.strip().upper()} ****{doc_last4}"


# --- Bóveda (AES-GCM) -----------------------------------------------------------------------


def _aes_key(key_version: int = KEY_VERSION) -> bytes:
    if key_version != KEY_VERSION:
        raise CryptoError(f"Versión de llave no soportada: {key_version}.")
    try:
        key = bytes.fromhex(settings.ENCRYPTION_KEY)
    except ValueError as exc:
        raise CryptoError("ENCRYPTION_KEY debe ser hexadecimal (openssl rand -hex 32).") from exc
    if len(key) != 32:
        raise CryptoError("ENCRYPTION_KEY debe tener 64 caracteres hex (32 bytes).")
    return key


def encrypt_identity(identity: dict[str, Any], person_key: str) -> EncryptedIdentity:
    """Cifra el JSON de identidad (nombre, documento, celular, dirección) para la bóveda."""
    plaintext = json.dumps(identity, ensure_ascii=False, sort_keys=True, default=str).encode("utf-8")
    nonce = os.urandom(NONCE_BYTES)
    ciphertext = AESGCM(_aes_key()).encrypt(nonce, plaintext, person_key.encode("utf-8"))
    return EncryptedIdentity(ciphertext=ciphertext, nonce=nonce, key_version=KEY_VERSION)


def decrypt_identity(
    ciphertext: bytes, nonce: bytes, person_key: str, key_version: int = KEY_VERSION
) -> dict[str, Any]:
    """Descifra la identidad. Falla si el ciphertext fue alterado o pertenece a otro person_key."""
    try:
        plaintext = AESGCM(_aes_key(key_version)).decrypt(
            bytes(nonce), bytes(ciphertext), person_key.encode("utf-8")
        )
    except InvalidTag as exc:
        raise CryptoError("No se pudo descifrar la identidad (datos alterados o llave incorrecta).") from exc
    return json.loads(plaintext.decode("utf-8"))
