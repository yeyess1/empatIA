"""Traza persistida del chat (tabla `chat_trace`, solo inserción): una fila por turno.

La ficha del caso la muestra en «Ver conversación del chat» (Flujo 3). El texto se guarda redactado
(sin documentos, celulares ni correos) y los botones se guardan por su etiqueta. Si la escritura
falla, se registra en el log y el chat sigue: la traza nunca tumba la conversación.
"""

from __future__ import annotations

import logging
import uuid
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import ChatTrace
from app.services.chat.privacidad import redactar

log = logging.getLogger(__name__)


def texto_usuario(entrada: dict | None, opts: list | None) -> str | None:
    """Lo que dijo la persona: texto redactado, o «[botón] etiqueta» (nunca el valor de una tarjeta)."""
    if not entrada:
        return None
    if entrada.get("texto"):
        return redactar(entrada["texto"])
    b = entrada.get("boton") or {}
    if "valor" in b and not isinstance(b["valor"], dict | list):
        etiqueta = next((o["etiqueta"] for o in opts or [] if o.get("valor") == b["valor"]), None)
        if etiqueta:
            return f"[botón] {etiqueta}"
    return f"[botón] {b.get('accion') or 'opciones'}"


def uso_modelo(traza: list[str]) -> bool:
    return any(t.startswith("modelo") and "sin respuesta" not in t for t in traza)


def guardar(conversation_id: str, turn: int, node: str | None, user_text: str | None, events: list,
            model: str | None, latency_ms: int) -> None:
    """Inserta la fila del turno en una sesión corta. Se corre como tarea de fondo tras responder."""
    from app.db.session import SessionLocal

    try:
        with SessionLocal() as db:
            db.add(ChatTrace(conversation_id=uuid.UUID(conversation_id), turn=min(turn, 32767), node=node,
                             user_text=user_text, events=events, model=model, latency_ms=latency_ms))
            db.commit()
    except Exception as exc:  # noqa: BLE001 — la traza nunca tumba el chat
        log.warning("chat: no se pudo guardar la traza (%s)", type(exc).__name__)


def leer(db: Session, conversation_id: str | None) -> list[dict[str, Any]] | None:
    """Turnos de una conversación, en orden. None si no hay conversación asociada."""
    if not conversation_id:
        return None
    try:
        cid = uuid.UUID(str(conversation_id))
    except ValueError:
        return None
    rows = db.scalars(select(ChatTrace).where(ChatTrace.conversation_id == cid)
                      .order_by(ChatTrace.turn, ChatTrace.id)).all()
    return [{"turn": r.turn, "node": r.node, "user_text": r.user_text, "events": r.events, "model": r.model,
             "latency_ms": r.latency_ms, "created_at": r.created_at} for r in rows]
