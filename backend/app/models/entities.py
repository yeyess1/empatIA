"""Entidades, convenios (Ruta A), usuarios de la plataforma y programas."""

import uuid
from datetime import date, datetime

from sqlalchemy import BigInteger, Boolean, CheckConstraint, Date, ForeignKey, Integer, Text, Uuid, text
from sqlalchemy.dialects.postgresql import ARRAY
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base
from app.models.common import (
    SUPPORT_TYPES, USER_ROLES, check_in, check_subset, created_at, is_synthetic, updated_at, uuid_pk,
)

ENTITY_KINDS = ("public", "foundation", "company", "control_body", "platform")
PRIVATE_KINDS = ("foundation", "company")


class Entity(Base):
    __tablename__ = "entity"
    __table_args__ = (
        check_in("kind", ENTITY_KINDS),
        check_in("legal_route", ("A", "B")),
        check_in("validation_status", ("pending", "validated", "rejected")),
        # legal_route solo aplica a privadas.
        CheckConstraint(
            "legal_route IS NULL OR kind IN ('foundation', 'company')", name="legal_route_private_only"
        ),
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    nit: Mapped[str] = mapped_column(Text, unique=True)
    name: Mapped[str] = mapped_column(Text)
    kind: Mapped[str] = mapped_column(Text)
    legal_route: Mapped[str | None] = mapped_column(Text)
    data_controller: Mapped[str | None] = mapped_column(Text)
    validation_status: Mapped[str] = mapped_column(Text, server_default=text("'pending'"))
    municipality_code: Mapped[str | None] = mapped_column(ForeignKey("municipality.divipola_code"))
    is_synthetic: Mapped[bool] = is_synthetic()
    created_at: Mapped[datetime] = created_at()
    updated_at: Mapped[datetime] = updated_at()


class Agreement(Base):
    """Convenio entre una entidad privada y una pública (Ruta A)."""

    __tablename__ = "agreement"
    __table_args__ = (
        check_subset("scope_support_types", SUPPORT_TYPES),
        check_in("status", ("active", "expired", "revoked")),
        CheckConstraint("valid_to >= valid_from", name="valid_range"),
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    private_entity_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("entity.id"))
    public_entity_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("entity.id"))
    number: Mapped[str] = mapped_column(Text)
    valid_from: Mapped[date] = mapped_column(Date)
    valid_to: Mapped[date] = mapped_column(Date)
    scope_municipalities: Mapped[list[str]] = mapped_column(ARRAY(Text), server_default=text("'{}'"))
    scope_support_types: Mapped[list[str]] = mapped_column(ARRAY(Text), server_default=text("'{}'"))
    file_path: Mapped[str | None] = mapped_column(Text)
    status: Mapped[str] = mapped_column(Text, server_default=text("'active'"))
    created_at: Mapped[datetime] = created_at()
    updated_at: Mapped[datetime] = updated_at()


class AppUser(Base):
    """Usuario institucional. id = auth.users.id. El ciudadano no tiene cuenta."""

    __tablename__ = "app_user"
    __table_args__ = (check_in("role", USER_ROLES),)

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("auth.users.id", ondelete="CASCADE"), primary_key=True
    )
    email: Mapped[str] = mapped_column(Text)
    entity_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("entity.id"))
    role: Mapped[str] = mapped_column(Text)
    active: Mapped[bool] = mapped_column(Boolean, server_default=text("true"))
    created_at: Mapped[datetime] = created_at()
    updated_at: Mapped[datetime] = updated_at()


class Program(Base):
    __tablename__ = "program"
    __table_args__ = (
        check_subset("support_types", SUPPORT_TYPES),
        CheckConstraint("budget_cop >= 0", name="budget_cop"),
        CheckConstraint("amount_per_person_cop >= 0", name="amount_per_person_cop"),
        CheckConstraint("slots > 0", name="slots"),
        CheckConstraint("valid_to >= valid_from", name="valid_range"),
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    entity_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("entity.id"))
    name: Mapped[str] = mapped_column(Text)
    funding_source: Mapped[str | None] = mapped_column(Text)
    budget_cop: Mapped[int | None] = mapped_column(BigInteger)
    support_types: Mapped[list[str]] = mapped_column(ARRAY(Text), server_default=text("'{}'"))
    municipalities: Mapped[list[str]] = mapped_column(ARRAY(Text), server_default=text("'{}'"))
    is_open: Mapped[bool] = mapped_column(Boolean, server_default=text("true"))
    # Oferta publicable (Flujo 11, Vista 2.8)
    amount_per_person_cop: Mapped[int | None] = mapped_column(BigInteger)
    slots: Mapped[int | None] = mapped_column(Integer)
    # NULL = todo el municipio. Sin FK (Postgres no admite FK sobre arreglos).
    comuna_ids: Mapped[list[uuid.UUID] | None] = mapped_column(ARRAY(Uuid))
    valid_from: Mapped[date | None] = mapped_column(Date)
    valid_to: Mapped[date | None] = mapped_column(Date)
    created_at: Mapped[datetime] = created_at()
    updated_at: Mapped[datetime] = updated_at()
