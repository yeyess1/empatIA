"""Traza del chat (explicabilidad del grafo LangGraph). Flujo 3 paso 4: «Ver conversación del chat»."""

import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import BigInteger, DateTime, Index, Integer, SmallInteger, Text, Uuid, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class ChatTrace(Base):
    """Un turno del chat: nodo, texto ya redactado por la API y la lista `traza` de eventos.

    Solo inserción: la migración 0006 le pone el trigger que rechaza UPDATE, DELETE y TRUNCATE.
    """

    __tablename__ = "chat_trace"
    __table_args__ = (Index("ix_chat_trace_conversation_id_turn", "conversation_id", "turn"),)

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    conversation_id: Mapped[uuid.UUID] = mapped_column(Uuid)
    turn: Mapped[int] = mapped_column(SmallInteger)
    node: Mapped[str | None] = mapped_column(Text)
    # Texto YA redactado (sin documentos ni celulares): lo redacta la API antes de insertar.
    user_text: Mapped[str | None] = mapped_column(Text)
    events: Mapped[list[dict[str, Any]]] = mapped_column(JSONB)
    model: Mapped[str | None] = mapped_column(Text)
    latency_ms: Mapped[int | None] = mapped_column(Integer)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=text("now()"))
