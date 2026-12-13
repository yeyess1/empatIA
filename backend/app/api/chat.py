"""Chat del comerciante: un turno por petición (Vista Chat, Modos 1 y 2).

El estado viaja firmado con HMAC entre turnos. El chat no envía solicitudes ni reportes: solo
prepara el resumen; el frontend los envía cuando la persona toca el botón.
Cada turno deja una fila en `chat_trace` (tarea de fondo, tras responder) para la ficha del caso.
"""

import time
import uuid

from fastapi import APIRouter, BackgroundTasks, HTTPException, status

from app.api.errors import SpanishValidationRoute
from app.core.config import settings
from app.schemas.chat import ChatTurnIn, ChatTurnOut
from app.services.chat import estado as firma
from app.services.chat import traza
from app.services.chat.explicacion import explicar
from app.services.chat.grafo import turno

router = APIRouter(prefix="/api/v1", tags=["chat"], route_class=SpanishValidationRoute)


@router.post(
    "/chat",
    response_model=ChatTurnOut,
    responses={400: {"description": "El estado de la conversación no es válido; empieza de nuevo"}},
)
def chat_turn(body: ChatTurnIn, tareas: BackgroundTasks) -> ChatTurnOut:
    inicio = time.monotonic()
    previo = None
    if body.estado:
        previo = firma.leer(body.estado)
        if previo is None:
            raise HTTPException(status.HTTP_400_BAD_REQUEST,
                                detail="La conversación no es válida. Empieza de nuevo.")
    entrada = None
    if body.boton is not None:
        entrada = {"boton": body.boton.model_dump(exclude_none=True)}
    elif body.texto and body.texto.strip():
        entrada = {"texto": body.texto.strip()}
    ctx = body.contexto.model_dump() if body.contexto else None
    out = turno(previo, body.modo, entrada, ctx)

    # Id de conversación y número de turno viajan en el estado firmado (el servidor no guarda la sesión).
    cid = (previo or {}).get("cid") or str(uuid.uuid4())
    n = int((previo or {}).get("n") or 0) + 1
    estado = {**out["estado"], "cid": cid, "n": n}
    tareas.add_task(
        traza.guardar, cid, n, out["esperando"], traza.texto_usuario(entrada, (previo or {}).get("opts")),
        out["traza"], settings.LLM_MODEL if traza.uso_modelo(out["traza"]) else None,
        int((time.monotonic() - inicio) * 1000),
    )
    return ChatTurnOut(eventos=out["eventos"], estado=firma.firmar(estado), esperando=out["esperando"],
                       traza=out["traza"], explicacion=explicar(out["traza"]), conversacion_id=cid)
