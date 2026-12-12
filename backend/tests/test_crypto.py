"""Seudonimización (HMAC) y bóveda (AES-GCM). Usa secretos de prueba, no los del .env."""

from datetime import date

import pytest

from app.core import crypto
from app.core.config import settings


@pytest.fixture(autouse=True)
def test_secrets(monkeypatch):
    monkeypatch.setattr(settings, "HMAC_SECRET", "test_hmac_secret")
    monkeypatch.setattr(settings, "ENCRYPTION_KEY", "11" * 32)


def test_normalize_doc():
    assert crypto.normalize_doc("cc", " 1.088.234.567 ") == "1088234567"
    assert crypto.normalize_doc("CC", "1088-234 567") == "1088234567"
    assert crypto.normalize_doc("ppt", "ab 12.345-c") == "AB12345C"
    with pytest.raises(ValueError):
        crypto.normalize_doc("TI", "123")
    with pytest.raises(ValueError):
        crypto.normalize_doc("CC", " . ")


def test_person_key_deterministic():
    k1 = crypto.person_key("CC", "1.088.234.567")
    k2 = crypto.person_key("cc", "1088234567")
    assert k1 == k2
    assert len(k1) == 64 and int(k1, 16) >= 0
    assert crypto.person_key("CE", "1088234567") != k1
    assert crypto.person_key("CC", "1088234568") != k1


def test_person_key_depends_on_secret(monkeypatch):
    k1 = crypto.person_key("CC", "1088234567")
    monkeypatch.setattr(settings, "HMAC_SECRET", "otro_secreto")
    assert crypto.person_key("CC", "1088234567") != k1


def test_issue_date_hmac():
    a = crypto.person_key("CC", "1088234567")
    b = crypto.person_key("CC", "42123456")
    d = date(2010, 5, 20)
    assert crypto.issue_date_hmac(a, d) == crypto.issue_date_hmac(a, "2010-05-20")
    assert crypto.issue_date_hmac(a, d) != crypto.issue_date_hmac(b, d)
    assert crypto.issue_date_hmac(a, d) != crypto.issue_date_hmac(a, date(2010, 5, 21))


def test_last4_and_mask():
    assert crypto.last4("1.088.230.101") == "0101"
    assert crypto.last4("12") == "0012"
    assert crypto.mask("cc", crypto.last4("1088230101")) == "CC ****0101"


def test_vault_round_trip():
    pk = crypto.person_key("CC", "1088230101")
    identity = {
        "full_name": "María Fernanda Ospina Restrepo",
        "doc_type": "CC",
        "doc_number": "1088230101",
        "phone": "3104567890",
        "address": "Cra 7 # 19-45, barrio San Nicolás, Pereira",
    }
    enc = crypto.encrypt_identity(identity, pk)
    assert enc.key_version == 1 and len(enc.nonce) == 12
    for value in ("María", "Ospina", "1088230101", "3104567890", "San Nicol"):
        assert value.encode() not in enc.ciphertext
    assert crypto.decrypt_identity(enc.ciphertext, enc.nonce, pk) == identity
    # Nonce aleatorio: cifrar dos veces no produce el mismo ciphertext.
    assert crypto.encrypt_identity(identity, pk).ciphertext != enc.ciphertext


def test_vault_rejects_other_person_or_tampering():
    pk = crypto.person_key("CC", "1088230101")
    enc = crypto.encrypt_identity({"full_name": "Jhon Jairo Cardona"}, pk)
    with pytest.raises(crypto.CryptoError):
        crypto.decrypt_identity(enc.ciphertext, enc.nonce, crypto.person_key("CC", "42123456"))
    tampered = bytes([enc.ciphertext[0] ^ 1]) + enc.ciphertext[1:]
    with pytest.raises(crypto.CryptoError):
        crypto.decrypt_identity(tampered, enc.nonce, pk)


def test_vault_bad_key(monkeypatch):
    monkeypatch.setattr(settings, "ENCRYPTION_KEY", "abc")
    with pytest.raises(crypto.CryptoError):
        crypto.encrypt_identity({"full_name": "x"}, "pk")
