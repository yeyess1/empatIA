"""Chat del comerciante: un turno por petición, sin base de datos (Vista Chat, Modos 1 y 2).

El estado viaja firmado con HMAC entre turnos. El chat no envía solicitudes ni reportes: solo
prepara el resumen; el frontend los envía cuando la persona toca el botón.
"""

from fastapi import APIRouter, HTTPException, status

from app.api.errors import SpanishValidationRoute
from app.schemas.chat import ChatTurnIn, ChatTurnOut
from app.services.chat import estado as firma
from app.services.chat.grafo import turno

router = APIRouter(prefix="/api/v1", tags=["chat"], route_class=SpanishValidationRoute)


@router.post(
    "/chat",
    response_model=ChatTurnOut,
    responses={400: {"description": "El estado de la conversación no es válido; empieza de nuevo"}},
)
def chat_turn(body: ChatTurnIn) -> ChatTurnOut:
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
    return ChatTurnOut(eventos=out["eventos"], estado=firma.firmar(out["estado"]),
                       esperando=out["esperando"], traza=out["traza"])
