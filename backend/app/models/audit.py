"""Bitácora general y log de visualizaciones. Sin datos de bóveda en claro."""

import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import BigInteger, DateTime, ForeignKey, Index, Text, Uuid, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class AuditLog(Base):
    __tablename__ = "audit_log"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    # Sin FK a propósito: la bitácora sobrevive aunque se borre el usuario.
    user_id: Mapped[uuid.UUID | None] = mapped_column(Uuid)
    action: Mapped[str] = mapped_column(Text)
    table_name: Mapped[str] = mapped_column(Text)
    record_id: Mapped[str | None] = mapped_column(Text)
    before: Mapped[dict[str, Any] | None] = mapped_column(JSONB)
    after: Mapped[dict[str, Any] | None] = mapped_column(JSONB)
    at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=text("now()"))


class ViewLog(Base):
    """Log de visualizaciones (RF-19, RNF-13): quién abrió qué ficha/entrega/solicitud y con qué filtros.

    Solo inserción: la migración 0003 le pone un trigger que rechaza UPDATE, DELETE y TRUNCATE.
    """

    __tablename__ = "view_log"
    __table_args__ = (Index("ix_view_log_record_table_record_id", "record_table", "record_id"),)

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    # Sin FK a propósito (como audit_log): el log sobrevive aunque se borre el usuario.
    user_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, index=True)
    role: Mapped[str | None] = mapped_column(Text)
    entity_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("entity.id"))
    record_table: Mapped[str] = mapped_column(Text)
    record_id: Mapped[str] = mapped_column(Text)
    filters: Mapped[dict[str, Any] | None] = mapped_column(JSONB)
    viewed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=text("now()"))
