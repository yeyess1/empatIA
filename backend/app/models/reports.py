"""Reportes ciudadanos y disputas («No lo recibí»)."""

import uuid
from datetime import date, datetime

from sqlalchemy import Boolean, Date, DateTime, ForeignKey, Text, text
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base
from app.models.common import check_in, created_at, folio_default, is_synthetic, updated_at, uuid_pk

REPORT_KINDS = ("not_received", "charge", "intermediary", "conditioning", "other")


class Report(Base):
    """description es restringida: nunca va a la entidad señalada."""

    __tablename__ = "report"
    __table_args__ = (
        check_in("kind", REPORT_KINDS),
        check_in("channel", ("button", "form", "chat")),
        check_in("status", ("received", "in_review", "referred", "closed")),
        check_in("priority", ("low", "medium", "high")),
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    folio: Mapped[str] = mapped_column(Text, unique=True, server_default=folio_default("REP"))
    kind: Mapped[str] = mapped_column(Text)
    # Para «Mis reportes»; con is_anonymous nadie más la ve.
    reporter_person_key: Mapped[str | None] = mapped_column(
        ForeignKey("person.person_key"), index=True
    )
    is_anonymous: Mapped[bool] = mapped_column(Boolean, server_default=text("true"))
    municipality_code: Mapped[str] = mapped_column(ForeignKey("municipality.divipola_code"))
    comuna_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("comuna.id"))
    neighborhood: Mapped[str | None] = mapped_column(Text)
    approx_date: Mapped[date | None] = mapped_column(Date)
    reported_entity_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("entity.id"))
    reported_program_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("program.id"))
    description: Mapped[str] = mapped_column(Text)
    channel: Mapped[str] = mapped_column(Text)
    suggested_classification: Mapped[str | None] = mapped_column(Text)
    final_classification: Mapped[str | None] = mapped_column(Text)
    assigned_control_body: Mapped[str | None] = mapped_column(Text)
    status: Mapped[str] = mapped_column(Text, server_default=text("'received'"))
    priority: Mapped[str | None] = mapped_column(Text)
    delivery_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("delivery.id"))
    group_key: Mapped[str | None] = mapped_column(Text)
    is_synthetic: Mapped[bool] = is_synthetic()
    created_at: Mapped[datetime] = created_at()
    updated_at: Mapped[datetime] = updated_at()


class Dispute(Base):
    """Lo que sí ve la entidad (Flujo 5, paso 4)."""

    __tablename__ = "dispute"
    __table_args__ = (check_in("status", ("open", "answered", "corrected", "acknowledged")),)

    id: Mapped[uuid.UUID] = uuid_pk()
    delivery_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("delivery.id"), index=True)
    report_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("report.id"), unique=True)
    citizen_comment: Mapped[str | None] = mapped_column(Text)
    due_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))  # 5 días hábiles
    entity_response: Mapped[str | None] = mapped_column(Text)
    responded_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    status: Mapped[str] = mapped_column(Text, server_default=text("'open'"))
    created_at: Mapped[datetime] = created_at()
    updated_at: Mapped[datetime] = updated_at()
