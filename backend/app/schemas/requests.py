"""Schemas del lado ciudadano de las solicitudes (Flujo 2 pasos 4-8, Vistas 1.3 y 1.4).

- Ofertas abiertas (`GET /programas`), borrador compartido chat/formulario (`/borradores`) y envío
  con constancia (`POST /solicitudes`).
- El borrador nunca guarda cédula, fecha de expedición ni celular: el celular va solo en el envío.
- Las respuestas nunca incluyen person_key ni datos de la bóveda.
"""

import uuid
from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.schemas.registration import ConsentIn, Loss

Source = Literal["chat", "form"]


# --- Ofertas abiertas ------------------------------------------------------------------------


class SupportTypeInfo(BaseModel):
    value: str = Field(examples=["working_capital"])
    label: str = Field(examples=["Capital de trabajo"])
    description: str = Field(examples=["Dinero para volver a surtir tu negocio: mercancía, insumos o herramientas."])


class NamedCode(BaseModel):
    code: str = Field(examples=["66001"])
    name: str = Field(examples=["Pereira"])


class NamedId(BaseModel):
    id: uuid.UUID
    name: str


class ProgramOffer(BaseModel):
    id: uuid.UUID
    name: str = Field(examples=["Reactívate Pereira – Capital de trabajo"])
    entity: NamedId
    support_types: list[SupportTypeInfo]
    amount_per_person_cop: int | None = Field(examples=[1000000])
    slots: int | None = Field(description="Cupos totales", examples=[1500])
    slots_remaining: int | None = Field(
        description="Cupos totales menos solicitudes aprobadas o entregadas del programa", examples=[1499]
    )
    municipalities: list[NamedCode]
    comunas: list[NamedId] | None = Field(description="null = todo el municipio")
    coverage_label: str = Field(examples=["Todo el municipio"])
    valid_from: date | None
    valid_to: date | None


# --- Borrador --------------------------------------------------------------------------------


class DraftCreate(BaseModel):
    kind: Literal["request"] = Field("request", description="Por ahora solo solicitudes de apoyo")
    origin: Source = Field(description="Dónde empezó la persona", examples=["chat"])


class DraftFields(BaseModel):
    """Campos parciales. Enviar `null` borra el campo. No admite datos personales (cédula, celular)."""

    model_config = ConfigDict(extra="forbid")

    productive_unit_id: uuid.UUID | None = Field(None, description="Unidad productiva propia (paso 1)")
    program_id: uuid.UUID | None = Field(None, description="Programa abierto que cubre la comuna del negocio (paso 2)")
    support_type: str | None = Field(None, description="Tipo de apoyo dentro del programa (paso 2)",
                                     examples=["working_capital"])
    losses: list[Loss] | None = Field(None, description="Qué perdió (paso 2)", examples=[["stand", "merchandise"]])
    narrative: str | None = Field(None, max_length=5000,
                                  description="Relato con las palabras de la persona, máx. 1.000 caracteres (paso 3)")


class DraftPatch(BaseModel):
    fields: DraftFields = Field(default_factory=DraftFields)
    source: Source = Field(description="Quién llenó estos campos: chat o formulario")
    current_step: int | None = Field(None, ge=1, le=4, description="Paso en que está la persona (1 a 4)")


class DraftUnitRef(BaseModel):
    id: uuid.UUID
    folio: str = Field(examples=["REG-2026-000456"])
    trade_label: str = Field(examples=["Jugos"])
    modality_label: str | None = Field(examples=["Ambulante"])
    municipality: str = Field(examples=["Pereira"])
    comuna: str = Field(examples=["Cuba"])


class DraftProgramRef(BaseModel):
    id: uuid.UUID
    name: str
    entity_name: str = Field(examples=["Alcaldía de Pereira"])
    amount_per_person_cop: int | None


class DraftLabels(BaseModel):
    productive_unit: DraftUnitRef | None = None
    program: DraftProgramRef | None = None
    support_type: str | None = Field(None, examples=["Capital de trabajo"])
    losses: list[str] | None = Field(None, examples=[["Puesto o local", "Mercancía"]])


class MissingField(BaseModel):
    field: str = Field(examples=["narrative"])
    label: str = Field(examples=["Cuéntanos qué pasó"])
    step: int = Field(examples=[3])


class DraftOut(BaseModel):
    id: uuid.UUID
    kind: Literal["request"]
    origin: Source
    fields: dict = Field(description="Valores guardados (códigos e ids)")
    field_sources: dict[str, Source] = Field(description="campo → chat | form (para marcar «desde el chat»)")
    labels: DraftLabels
    missing_fields: list[MissingField]
    complete: bool = Field(description="Listo para el paso 4 (celular, autorización y Enviar)")
    current_step: int
    suggested_step: int = Field(description="Primer paso con campos faltantes; 4 si está completo")
    total_steps: int = 4
    progress_label: str = Field(examples=["3 de 4"])
    expires_at: datetime
    updated_at: datetime


# --- Envío y constancia ----------------------------------------------------------------------


class RequestSubmit(BaseModel):
    draft_id: uuid.UUID
    phone: str = Field(min_length=7, max_length=20, description="Celular para avisos (va a la bóveda cifrada)",
                       examples=["3104567890"])
    consent: ConsentIn
    chat_conversation_id: uuid.UUID | None = Field(
        None, description="`conversacion_id` del chat, si la solicitud se armó conversando (traza en la ficha)")
    desired_benefit: str | None = Field(
        None, max_length=200, examples=["Una nevera para el puesto de jugos"],
        description="Beneficio que la persona desea recibir (opcional). Se guarda en request.form_fields.",
    )

    @field_validator("desired_benefit")
    @classmethod
    def _strip_benefit(cls, value: str | None) -> str | None:
        return (value or "").strip() or None


class Seal(BaseModel):
    text: str = Field(examples=["CONSTANCIA EMITIDA · VERIFICADO"])


class RequestCertificate(BaseModel):
    """Constancia de solicitud (Vista 1.4)."""

    folio: str = Field(examples=["SOL-2026-000123"])
    masked: str = Field(examples=["CC ****0202"])
    support_type: str = Field(examples=["working_capital"])
    support_type_label: str = Field(examples=["Capital de trabajo"])
    program: NamedId
    entity_name: str = Field(examples=["Alcaldía de Pereira"])
    created_at: datetime
    status: str = Field(examples=["received"])
    status_label: str = Field(examples=["Recibida"])
    channel: Literal["chat", "form", "field_agent"]
    channel_label: str = Field(examples=["Chat"])
    seal: Seal
    next_steps: list[str]
    share_text: str = Field(description="Texto para «Compartir» por WhatsApp")
    whatsapp_url: str = Field(description="https://wa.me/?text=<share_text codificado>")


class TimelineEvent(BaseModel):
    status: str = Field(examples=["received"])
    status_label: str = Field(examples=["Recibida"])
    note: str | None = Field(examples=["Solicitud recibida por chat"])
    at: datetime


class RequestStatusOut(BaseModel):
    folio: str = Field(examples=["SOL-2026-000123"])
    support_type: str
    support_type_label: str
    program: NamedId | None
    entity_name: str | None
    status: str
    status_label: str
    created_at: datetime
    timeline: list[TimelineEvent] = Field(description="Del más antiguo al más reciente")
