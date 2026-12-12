"""Personas (capa 1, seudonimizada), bóveda de identidad (capa 2), unidades productivas y bitácora de reidentificación."""

import uuid
from datetime import datetime

from geoalchemy2 import Geometry, WKBElement
from sqlalchemy import (
    Boolean, CheckConstraint, CHAR, DateTime, ForeignKey, LargeBinary, SmallInteger, Text, text,
)
from sqlalchemy.dialects.postgresql import ARRAY
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base
from app.models.common import (
    CHANNELS, USER_ROLES, VAULT_SCHEMA, check_in, check_subset, created_at, folio_default,
    is_synthetic, updated_at, uuid_pk,
)

TRADES = ("juices", "fruits", "food", "phone_minutes", "clothing", "other")
LOSSES = ("stand", "merchandise", "customers", "tools", "displaced")
LOSS_RANGES = ("lt_1m", "1m_5m", "5m_20m", "gt_20m")


class Person(Base):
    """person_key = HMAC-SHA256(HMAC_SECRET, doc_type + doc_number) en hex (lo calcula la API)."""

    __tablename__ = "person"
    __table_args__ = (check_in("doc_type", ("CC", "CE", "PPT", "PEP")),)

    person_key: Mapped[str] = mapped_column(Text, primary_key=True)
    doc_type: Mapped[str] = mapped_column(Text)
    issue_date_hmac: Mapped[str | None] = mapped_column(Text)
    doc_last4: Mapped[str] = mapped_column(CHAR(4))
    municipality_code: Mapped[str | None] = mapped_column(ForeignKey("municipality.divipola_code"))
    is_registered: Mapped[bool] = mapped_column(Boolean, server_default=text("false"))
    is_synthetic: Mapped[bool] = is_synthetic()
    created_at: Mapped[datetime] = created_at()
    updated_at: Mapped[datetime] = updated_at()


class VaultIdentity(Base):
    """Bóveda: JSON cifrado con AES-GCM (nombre, documento, celular, dirección). Esquema no expuesto."""

    __tablename__ = "identity"
    __table_args__ = {"schema": VAULT_SCHEMA}

    person_key: Mapped[str] = mapped_column(
        ForeignKey("person.person_key", ondelete="CASCADE"), primary_key=True
    )
    ciphertext: Mapped[bytes] = mapped_column(LargeBinary)
    nonce: Mapped[bytes] = mapped_column(LargeBinary)
    key_version: Mapped[int] = mapped_column(SmallInteger, server_default=text("1"))
    created_at: Mapped[datetime] = created_at()
    updated_at: Mapped[datetime] = updated_at()


class ProductiveUnit(Base):
    __tablename__ = "productive_unit"
    __table_args__ = (
        check_in("formality", ("formal", "informal")),
        check_in("trade", TRADES),
        check_in("modality", ("ambulant", "stationary", "semi_stationary")),
        check_subset("losses", LOSSES),
        check_in("estimated_loss_range", LOSS_RANGES),
        check_in("origin", CHANNELS),
        # Formal: NIT, matrícula y dirección obligatorios. Informal: modalidad obligatoria.
        CheckConstraint(
            "(formality = 'formal' AND nit IS NOT NULL AND mercantile_registration IS NOT NULL"
            " AND business_address IS NOT NULL)"
            " OR (formality = 'informal' AND modality IS NOT NULL)",
            name="formality_fields",
        ),
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    folio: Mapped[str] = mapped_column(Text, unique=True, server_default=folio_default("REG"))
    person_key: Mapped[str] = mapped_column(ForeignKey("person.person_key"), index=True)
    formality: Mapped[str] = mapped_column(Text)
    trade: Mapped[str] = mapped_column(Text)
    trade_other: Mapped[str | None] = mapped_column(Text)
    modality: Mapped[str | None] = mapped_column(Text)
    nit: Mapped[str | None] = mapped_column(Text)
    mercantile_registration: Mapped[str | None] = mapped_column(Text)
    business_address: Mapped[str | None] = mapped_column(Text)
    municipality_code: Mapped[str] = mapped_column(ForeignKey("municipality.divipola_code"))
    comuna_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("comuna.id"))
    reference_point: Mapped[WKBElement | None] = mapped_column(
        Geometry("POINT", srid=4326, spatial_index=True), nullable=True
    )
    losses: Mapped[list[str]] = mapped_column(ARRAY(Text), server_default=text("'{}'"))
    estimated_loss_range: Mapped[str] = mapped_column(Text)
    origin: Mapped[str] = mapped_column(Text)
    registered_by_user_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("app_user.id"))
    consent_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    consent_version: Mapped[str] = mapped_column(Text)
    is_synthetic: Mapped[bool] = is_synthetic()
    created_at: Mapped[datetime] = created_at()
    updated_at: Mapped[datetime] = updated_at()


class IdentityAccess(Base):
    """Bitácora de reidentificación (Flujo 6): quién vio la identidad de quién y por qué."""

    __tablename__ = "identity_access"
    __table_args__ = (
        check_in("role", USER_ROLES),
        CheckConstraint("length(btrim(reason)) > 0", name="reason"),
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("app_user.id"))
    role: Mapped[str] = mapped_column(Text)
    person_key: Mapped[str] = mapped_column(ForeignKey("person.person_key"), index=True)
    reason: Mapped[str] = mapped_column(Text)
    accessed_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=text("now()")
    )
