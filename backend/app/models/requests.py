"""Borradores (chat/formulario), solicitudes, su línea de tiempo y revisiones."""

import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import DateTime, ForeignKey, SmallInteger, Text, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base
from app.models.common import (
    CHANNELS, REQUEST_STATUSES, SUPPORT_TYPES, check_in, created_at, folio_default, is_synthetic,
    updated_at, uuid_pk,
)


class Draft(Base):
    """Borrador compartido por chat y formulario. Sin datos de bóveda en claro."""

    __tablename__ = "draft"
    __table_args__ = (check_in("kind", ("registration", "request")), check_in("origin", CHANNELS))

    id: Mapped[uuid.UUID] = uuid_pk()
    kind: Mapped[str] = mapped_column(Text)
    person_key: Mapped[str | None] = mapped_column(ForeignKey("person.person_key"))
    fields: Mapped[dict[str, Any]] = mapped_column(JSONB, server_default=text("'{}'::jsonb"))
    # campo -> 'chat' | 'form'
    field_sources: Mapped[dict[str, Any]] = mapped_column(JSONB, server_default=text("'{}'::jsonb"))
    current_step: Mapped[int] = mapped_column(SmallInteger, server_default=text("0"))
    origin: Mapped[str] = mapped_column(Text)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = created_at()
    updated_at: Mapped[datetime] = updated_at()


class Request(Base):
    __tablename__ = "request"
    __table_args__ = (
        check_in("support_type", SUPPORT_TYPES),
        check_in("channel", CHANNELS),
        check_in("status", REQUEST_STATUSES),
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    folio: Mapped[str] = mapped_column(Text, unique=True, server_default=folio_default("SOL"))
    person_key: Mapped[str] = mapped_column(ForeignKey("person.person_key"), index=True)
    productive_unit_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("productive_unit.id"))
    program_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("program.id"))
    support_type: Mapped[str] = mapped_column(Text)
    form_fields: Mapped[dict[str, Any]] = mapped_column(JSONB, server_default=text("'{}'::jsonb"))
    narrative: Mapped[str | None] = mapped_column(Text)
    channel: Mapped[str] = mapped_column(Text)
    status: Mapped[str] = mapped_column(Text, server_default=text("'received'"))
    # en RUD, solicitud abierta del mismo tipo, ya recibió ese tipo
    auto_checks: Mapped[dict[str, Any]] = mapped_column(JSONB, server_default=text("'{}'::jsonb"))
    consent_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    consent_version: Mapped[str] = mapped_column(Text)
    is_synthetic: Mapped[bool] = is_synthetic()
    created_at: Mapped[datetime] = created_at()
    updated_at: Mapped[datetime] = updated_at()


class RequestEvent(Base):
    """Línea de tiempo de GET /solicitudes/{folio}."""

    __tablename__ = "request_event"
    __table_args__ = (check_in("status", REQUEST_STATUSES),)

    id: Mapped[uuid.UUID] = uuid_pk()
    request_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("request.id", ondelete="CASCADE"), index=True
    )
    status: Mapped[str] = mapped_column(Text)
    note: Mapped[str | None] = mapped_column(Text)
    actor_user_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("app_user.id"))
    at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=text("now()"))


class Review(Base):
    __tablename__ = "review"
    __table_args__ = (check_in("decision", ("approve", "reject", "request_info")),)

    id: Mapped[uuid.UUID] = uuid_pk()
    request_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("request.id"), index=True)
    reviewer_user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("app_user.id"))
    checklist: Mapped[dict[str, Any]] = mapped_column(JSONB, server_default=text("'{}'::jsonb"))
    decision: Mapped[str] = mapped_column(Text)
    reason: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = created_at()
