"""Lotes de carga, entregas y alertas de duplicado."""

import uuid
from datetime import date, datetime
from typing import Any

from sqlalchemy import BigInteger, Boolean, CheckConstraint, Date, DateTime, ForeignKey, Index, Integer, Text, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base
from app.models.common import (
    SUPPORT_TYPES, check_in, created_at, folio_default, is_synthetic, updated_at, uuid_pk,
)


class Batch(Base):
    """Lote. rows_preview guarda filas ya con HMAC, nunca cédulas en claro."""

    __tablename__ = "batch"
    __table_args__ = (
        check_in("source", ("csv", "api", "mcp")),
        check_in("status", ("validating", "previewed", "confirmed", "cancelled")),
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    folio: Mapped[str] = mapped_column(Text, unique=True, server_default=folio_default("LOTE", 4))
    entity_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("entity.id"))
    program_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("program.id"))
    uploaded_by: Mapped[uuid.UUID] = mapped_column(ForeignKey("app_user.id"))
    source: Mapped[str] = mapped_column(Text)
    status: Mapped[str] = mapped_column(Text, server_default=text("'validating'"))
    total_rows: Mapped[int] = mapped_column(Integer, server_default=text("0"))
    ok_rows: Mapped[int] = mapped_column(Integer, server_default=text("0"))
    error_rows: Mapped[int] = mapped_column(Integer, server_default=text("0"))
    duplicate_rows: Mapped[int] = mapped_column(Integer, server_default=text("0"))
    column_mapping: Mapped[dict[str, Any] | None] = mapped_column(JSONB)
    rows_preview: Mapped[Any | None] = mapped_column(JSONB)
    error_report: Mapped[Any | None] = mapped_column(JSONB)
    idempotency_key: Mapped[str | None] = mapped_column(Text, unique=True)
    confirmed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = created_at()
    updated_at: Mapped[datetime] = updated_at()


class Delivery(Base):
    __tablename__ = "delivery"
    __table_args__ = (
        check_in("beneficiary_kind", ("natural_person", "public_entity", "organization")),
        check_in("support_type", SUPPORT_TYPES),
        check_in("zone", ("urban", "rural")),
        check_in("legal_basis", ("public", "A", "B")),
        check_in("status", ("active", "confirmed", "disputed", "cancelled")),
        CheckConstraint("amount_cop >= 0", name="amount_cop"),
        # En especie: sin valor (NULL, nunca 0). Migración 0005.
        CheckConstraint("NOT in_kind OR amount_cop IS NULL", name="in_kind_amount"),
        Index("ix_delivery_person_key_support_type", "person_key", "support_type"),
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    folio: Mapped[str] = mapped_column(Text, unique=True, server_default=folio_default("ENT"))
    person_key: Mapped[str] = mapped_column(ForeignKey("person.person_key"))
    beneficiary_kind: Mapped[str] = mapped_column(Text)
    entity_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("entity.id"), index=True)
    program_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("program.id"))
    agreement_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("agreement.id"))
    support_type: Mapped[str] = mapped_column(Text)
    amount_cop: Mapped[int | None] = mapped_column(BigInteger)
    # Donación en especie sin valor estimado (kit humanitario, reparación u «Otro»): amount_cop NULL
    in_kind: Mapped[bool] = mapped_column(Boolean, server_default=text("false"))
    # campos por tipo de apoyo (Vista 2.6)
    details: Mapped[dict[str, Any]] = mapped_column(JSONB, server_default=text("'{}'::jsonb"))
    delivered_at: Mapped[date] = mapped_column(Date)
    municipality_code: Mapped[str] = mapped_column(ForeignKey("municipality.divipola_code"))
    zone: Mapped[str] = mapped_column(Text)
    comuna_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("comuna.id"), index=True)
    neighborhood: Mapped[str | None] = mapped_column(Text)
    legal_basis: Mapped[str] = mapped_column(Text)
    receipt_code: Mapped[str | None] = mapped_column(Text)
    # Evidencia de autorización (Ruta B)
    consent_medium: Mapped[str | None] = mapped_column(Text)
    consent_date: Mapped[date | None] = mapped_column(Date)
    consent_support_code: Mapped[str | None] = mapped_column(Text)
    consent_collected_by: Mapped[str | None] = mapped_column(Text)
    consent_audit_status: Mapped[str | None] = mapped_column(Text)
    batch_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("batch.id"), index=True)
    request_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("request.id"), unique=True)
    status: Mapped[str] = mapped_column(Text, server_default=text("'active'"))
    # El ciudadano tocó «Sí lo recibí» (Flujo 1, paso 3b) o se resolvió una disputa.
    confirmed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    registered_by_user_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("app_user.id"))
    is_synthetic: Mapped[bool] = is_synthetic()
    created_at: Mapped[datetime] = created_at()
    updated_at: Mapped[datetime] = updated_at()


class DuplicateAlert(Base):
    """Misma person_key + mismo support_type + entrega previa no cancelada.

    Existe aunque no se cree la entrega («duplicados evitados» = decision='cancelled').
    """

    __tablename__ = "duplicate_alert"
    __table_args__ = (
        check_in("support_type", SUPPORT_TYPES),
        check_in("decision", ("pending", "cancelled", "registered_justified")),
        CheckConstraint(
            "decision <> 'registered_justified' OR justification IS NOT NULL",
            name="justification_required",
        ),
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    person_key: Mapped[str] = mapped_column(ForeignKey("person.person_key"))
    entity_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("entity.id"))  # quien intenta
    support_type: Mapped[str] = mapped_column(Text)
    previous_delivery_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("delivery.id"))
    attempted_delivery_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("delivery.id"))
    batch_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("batch.id"))
    decision: Mapped[str] = mapped_column(Text, server_default=text("'pending'"))
    justification: Mapped[str | None] = mapped_column(Text)
    decided_by: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("app_user.id"))
    decided_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = created_at()
