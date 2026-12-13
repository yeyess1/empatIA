"""Schemas del chat del comerciante (POST /api/v1/chat).

El chat no recibe cédula, fecha de expedición ni celular: esos datos van del frontend a
/consulta, /registro y /solicitudes con campos directos. Aquí solo viaja lo que la persona
escribe en la conversación y los botones que toca.
"""

from typing import Any, Literal

from pydantic import BaseModel, Field


class ChatButton(BaseModel):
    accion: str | None = Field(None, max_length=40, examples=["registrado"])
    valor: Any = Field(None, examples=["ambulante"])


class ChatBusiness(BaseModel):
    folio: str = Field(..., max_length=40, examples=["REG-2026-000456"])
    label: str | None = Field(None, max_length=120, examples=["Jugos · Ambulante · Pereira"])
    ciudad: str | None = Field(None, max_length=40, examples=["Pereira"])
    comuna: str | None = Field(None, max_length=80, examples=["Cuba"])


class ChatContext(BaseModel):
    identificado: bool = False
    negocios: list[ChatBusiness] = Field(default_factory=list, max_length=20)
    entrega_folio: str | None = Field(None, max_length=40)
    reporte_folio: str | None = Field(None, max_length=40)


class ChatTurnIn(BaseModel):
    modo: Literal["pedir", "reportar"]
    texto: str | None = Field(None, max_length=2000, examples=["vendía jugos en un carrito en el centro de Pereira"])
    boton: ChatButton | None = None
    estado: str | None = Field(None, max_length=20000, description="Estado firmado que devolvió el turno anterior")
    contexto: ChatContext | None = None


class ChatTurnOut(BaseModel):
    eventos: list[dict[str, Any]]
    estado: str = Field(..., description="Estado firmado; reenviarlo tal cual en el siguiente turno")
    esperando: str | None = None
    traza: list[str] = Field(default_factory=list, description="Pasos del agente (para «Ver conversación del chat»)")
    explicacion: dict[str, str] | None = Field(
        None, description="«¿Por qué respondí esto?»: {texto, fuente: ia|reglas|seguridad|sistema}")
    conversacion_id: str | None = Field(
        None, description="Id de la conversación; enviarlo como chat_conversation_id en POST /solicitudes",
        examples=["7d1c2a9e-4b1f-4c3a-9a51-2f0e8b6d3c10"])
