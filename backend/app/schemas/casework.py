"""Schemas de la bandeja de solicitudes, ficha del caso, revisión y «Marcar como entregada» (Flujo 3, Vista 2.5).

Documento siempre enmascarado (CC ****0202). Nunca person_key ni datos de la bóveda.
"""

import uuid
from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, Field, field_validator

from app.models.common import REQUEST_STATUSES
from app.schemas.deliveries import DeliveryOut

RequestStatus = Literal[REQUEST_STATUSES]  # type: ignore[valid-type]


class InboxItem(BaseModel):
    folio: str = Field(examples=["SOL-2026-000123"])
    document_masked: str = Field(examples=["CC ****0202"])
    program_id: uuid.UUID | None
    program_name: str | None = Field(None, examples=["Reactívate Pereira – Capital de trabajo"])
    support_type: str = Field(examples=["working_capital"])
    support_type_label: str = Field(examples=["Capital de trabajo"])
    municipality_name: str = Field(examples=["Pereira"])
    comuna_id: uuid.UUID
    comuna_name: str = Field(examples=["Cuba"])
    trade_label: str = Field(examples=["Jugos"])
    channel: str = Field(examples=["chat"])
    channel_label: str = Field(examples=["Chat"])
    status: str = Field(examples=["received"])
    status_label: str = Field(examples=["Recibida"])
    created_at: datetime
    days_waiting: int = Field(description="Días desde que llegó la solicitud")


class InboxPage(BaseModel):
    items: list[InboxItem]
    total: int
    limit: int
    offset: int


class CaseCheck(BaseModel):
    code: Literal["registered", "previous_support", "open_same_type", "rud"]
    ok: bool | None = Field(description="True = ✓, False = alerta, None = sin datos")
    label: str = Field(examples=["Sin apoyos previos"])


class CaseRegistration(BaseModel):
    folio: str = Field(examples=["REG-2026-000456"])
    formality: str
    formality_label: str = Field(examples=["Informal"])
    modality: str | None
    modality_label: str | None = Field(None, examples=["Ambulante"])
    trade: str
    trade_label: str = Field(examples=["Jugos"])
    losses: list[str] = Field(examples=[["Puesto o local", "Mercancía"]])
    estimated_loss_label: str = Field(examples=["Entre $1.000.000 y $5.000.000"])


class CaseTimelineEvent(BaseModel):
    status: str
    status_label: str
    note: str | None
    at: datetime


class CaseReview(BaseModel):
    decision: str
    decision_label: str = Field(examples=["Aprobada"])
    reason: str | None
    checklist: dict[str, bool]
    created_at: datetime


class ChecklistItem(BaseModel):
    code: str = Field(examples=["existed_before"])
    label: str = Field(examples=["El puesto existía antes del sismo"])


class CaseFile(BaseModel):
    """Ficha del caso (Vista 2.5). Su apertura queda en el log de visualizaciones."""

    folio: str = Field(examples=["SOL-2026-000123"])
    document_masked: str = Field(examples=["CC ****0202"])
    status: str
    status_label: str
    support_type: str
    support_type_label: str = Field(examples=["Capital de trabajo"])
    program_id: uuid.UUID | None
    program_name: str | None
    suggested_amount_cop: int | None = Field(None, description="Monto por persona del programa", examples=[1000000])
    municipality_name: str = Field(examples=["Pereira"])
    comuna_name: str = Field(examples=["Cuba"])
    channel: str
    channel_label: str
    created_at: datetime
    days_waiting: int
    registration: CaseRegistration
    checks: list[CaseCheck]
    narrative: str | None = Field(None, examples=["Se me cayó el carrito de jugos en el sismo."])
    desired_benefit: str | None = Field(None, description="Beneficio que la persona desea recibir (opcional)")
    chat_trace: list[dict] | None = Field(None, description=(
        "«Ver conversación del chat»: turnos en orden {turn, node, user_text (redactado), events, model, latency_ms, "
        "created_at}. null si la solicitud no vino del chat"))
    checklist: list[ChecklistItem]
    timeline: list[CaseTimelineEvent]
    reviews: list[CaseReview]
    delivery_folio: str | None = Field(None, description="Entrega creada con «Marcar como entregada»")
    can_review: bool
    can_deliver: bool


class ReviewIn(BaseModel):
    checklist: dict[str, bool] = Field(default_factory=dict,
                                       examples=[{"existed_before": True, "damage_visible": True}])
    decision: Literal["approve", "reject", "request_info"]
    reason: str | None = Field(None, max_length=1000, examples=["No se pudo verificar el puesto"])

    @field_validator("reason")
    @classmethod
    def _strip(cls, value: str | None) -> str | None:
        return (value or "").strip() or None


class ReviewOut(BaseModel):
    folio: str
    decision: str
    decision_label: str
    status: str
    status_label: str
    message: str = Field(examples=["Solicitud aprobada. Ya puedes marcarla como entregada."])


class DeliverIn(BaseModel):
    amount_cop: int | None = Field(None, description="Por defecto, el monto por persona del programa",
                                   examples=[1000000])
    delivered_at: date | None = Field(None, description="Por defecto, hoy (hora de Colombia)")
    receipt_code: str | None = Field(None, max_length=60, examples=["CE-2026-0931"])
    details: dict = Field(default_factory=dict,
                          description="Campos por tipo de apoyo; si faltan se completan con valores de la solicitud")


class DeliverOut(BaseModel):
    request_folio: str = Field(examples=["SOL-2026-000123"])
    request_status: str = Field(examples=["delivered"])
    request_status_label: str = Field(examples=["Entregada"])
    delivery: DeliveryOut
    message: str = Field(examples=["Entrega ENT-2026-005001 creada y ligada a la solicitud."])
