"""Schemas de «No lo recibí», reportes ciudadanos y alertas de la entidad (Flujo 5, Vistas 1.2 y 2.7).

La entidad señalada nunca recibe `description` de un reporte: sus schemas no tienen ese campo.
"""

import uuid
from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, Field, field_validator

from app.models.reports import REPORT_KINDS

ReportKind = Literal[REPORT_KINDS]  # type: ignore[valid-type]


def _clean(value: str | None) -> str | None:
    return (value or "").strip() or None


class DisputeIn(BaseModel):
    comment: str | None = Field(None, max_length=1000, examples=["No reconozco esta entrega, nunca me llegó."])

    @field_validator("comment")
    @classmethod
    def _strip(cls, value: str | None) -> str | None:
        return _clean(value)


class DisputeCreatedOut(BaseModel):
    report_folio: str = Field(examples=["REP-2026-000045"])
    delivery_folio: str = Field(examples=["ENT-2026-004987"])
    delivery_status: str = Field(examples=["disputed"])
    delivery_status_label: str = Field(examples=["En disputa"])
    due_at: datetime = Field(description="Plazo de respuesta de la entidad (5 días hábiles)")
    message: str


class ReportIn(BaseModel):
    kind: ReportKind
    municipality_code: str = Field(pattern=r"^\d{5}$", examples=["66001"])
    comuna_id: uuid.UUID | None = None
    neighborhood: str | None = Field(None, max_length=120, examples=["Lago Uribe"])
    approx_date: date | None = None
    reported_entity_id: uuid.UUID | None = None
    reported_program_id: uuid.UUID | None = None
    description: str = Field(min_length=3, max_length=4000, examples=["Un señor me pidió 50 mil para meterme en la lista"])
    is_anonymous: bool = True
    delivery_folio: str | None = Field(None, examples=["ENT-2026-004987"], description="Solo con sesión ciudadana")
    channel: Literal["form", "chat"] = "form"

    @field_validator("neighborhood")
    @classmethod
    def _strip(cls, value: str | None) -> str | None:
        return _clean(value)


class ReportPatch(BaseModel):
    """El dueño completa su reporte (p. ej. tras «No lo recibí»). `description` se agrega al texto existente."""

    description: str | None = Field(None, max_length=4000, examples=["Un intermediario se quedó con la mitad"])
    neighborhood: str | None = Field(None, max_length=120)
    approx_date: date | None = None
    is_anonymous: bool | None = None

    @field_validator("description", "neighborhood")
    @classmethod
    def _strip(cls, value: str | None) -> str | None:
        return _clean(value)


class ReportStep(BaseModel):
    status: str
    label: str
    done: bool
    current: bool


class ReportOut(BaseModel):
    """Lo que ve quien reporta: solo la etapa, nunca la gestión interna."""

    folio: str = Field(examples=["REP-2026-000045"])
    kind: str
    kind_label: str = Field(examples=["No lo recibí"])
    status: str
    status_label: str = Field(examples=["Remitido a Procuraduría"])
    steps: list[ReportStep]
    is_anonymous: bool
    delivery_folio: str | None = None
    created_at: datetime
    message: str | None = None


# --- Alertas de la entidad (Vista 2.7) -------------------------------------------------------


class EntityDispute(BaseModel):
    id: uuid.UUID
    delivery_folio: str = Field(examples=["ENT-2026-004987"])
    document_masked: str = Field(examples=["CC ****0101"])
    program_name: str
    support_type_label: str
    amount_cop: int | None
    delivered_at: date
    municipality_name: str
    comuna_name: str
    receipt_code: str | None
    citizen_comment: str | None = Field(description="Comentario del beneficiario (no el texto del reporte)")
    status: str
    status_label: str = Field(examples=["Sin respuesta"])
    due_at: datetime
    business_days_left: int = Field(description="Días hábiles que quedan (negativo si venció)")
    overdue: bool
    created_at: datetime


class EntityDuplicateAlert(BaseModel):
    id: uuid.UUID
    document_masked: str
    support_type: str
    support_type_label: str
    message: str = Field(examples=["Esta persona ya recibió este tipo de apoyo."])
    created_at: datetime


class ReportNotice(BaseModel):
    """Aviso sin texto: hay reportes en revisión sobre un programa de la entidad."""

    program_id: uuid.UUID | None
    program_name: str | None
    count: int
    message: str = Field(examples=["Hay un reporte en revisión sobre tu programa."])


class EntityAlertsOut(BaseModel):
    disputes: list[EntityDispute]
    duplicate_alerts: list[EntityDuplicateAlert]
    report_notices: list[ReportNotice]


class DisputeResponseIn(BaseModel):
    response: str = Field(min_length=3, max_length=2000, examples=["Adjuntamos el comprobante NQ-88412093."])
    status: Literal["answered", "corrected", "acknowledged"]


class DisputeResponseOut(BaseModel):
    id: uuid.UUID
    status: str
    status_label: str
    responded_at: datetime
    on_time: bool
    message: str
