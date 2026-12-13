"""Schemas del ente de control (Flujo 6, Vistas 3.1 a 3.4). Identidades siempre enmascaradas salvo «Ver identidad»."""

import uuid
from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, Field, field_validator

from app.schemas.reports import ReportKind

ControlBody = Literal["Procuraduría", "Contraloría", "Fiscalía", "Personería"]


class RiskEntity(BaseModel):
    entity_id: uuid.UUID
    entity_name: str = Field(examples=["Fundación Z"])
    entity_kind_label: str = Field(examples=["Fundación"])
    deliveries: int
    disputes: int
    reports: int
    risk_ratio: float = Field(description="(disputas + reportes) ÷ entregas", examples=[0.041])
    risk_pct: float = Field(examples=[4.1])
    disputes_on_time_pct: float | None = Field(None, description="% de disputas respondidas dentro del plazo "
                                               "(None = sin disputas)")
    last_delivery_at: datetime | None = Field(None, description="Fecha del último registro de entrega")


class ControlSummary(BaseModel):
    open_reports: int
    priority_reports: int
    disputes: int
    disputes_unanswered: int
    disputes_overdue: int = Field(description="Abiertas y con el plazo de 5 días hábiles vencido")
    justified_duplicates: int
    top_entities: list[RiskEntity]


class ControlReport(BaseModel):
    folio: str = Field(examples=["REP-2026-000045"])
    kind: str
    kind_label: str
    channel: str
    channel_label: str = Field(examples=["No lo recibí (botón)"])
    municipality_name: str
    comuna_name: str | None
    neighborhood: str | None
    approx_date: date | None
    entity_name: str | None
    program_name: str | None
    delivery_folio: str | None
    description: str = Field(description="Texto completo: solo lo ve el ente de control")
    is_anonymous: bool
    reporter_masked: str | None = Field(None, description="Solo si el reporte no es anónimo")
    suggested_classification: str | None
    suggested_classification_label: str | None
    suggested_control_body: str | None = Field(None, examples=["Procuraduría"])
    final_classification: str | None
    final_classification_label: str | None
    assigned_control_body: str | None
    status: str
    status_label: str = Field(examples=["Remitido a Procuraduría"])
    priority: str | None
    priority_label: str | None = Field(None, examples=["Alta"])
    created_at: datetime


class ReportGroup(BaseModel):
    group_key: str
    label: str = Field(examples=["Pereira · Centro · Fundación Z – Apoyo económico a comerciantes"])
    count: int
    reports: list[ControlReport]


class ControlReportsOut(BaseModel):
    total: int
    groups: list[ReportGroup]


class ControlReportPatch(BaseModel):
    final_classification: ReportKind | None = None
    status: Literal["received", "in_review", "referred", "closed"] | None = None
    assigned_control_body: ControlBody | None = None
    priority: Literal["low", "medium", "high"] | None = None


class ControlDispute(BaseModel):
    id: uuid.UUID
    delivery_folio: str
    entity_name: str
    program_name: str
    document_masked: str
    amount_cop: int | None
    delivered_at: date
    municipality_name: str
    comuna_name: str
    citizen_comment: str | None
    entity_response: str | None
    responded_at: datetime | None
    status: str
    status_label: str
    due_at: datetime
    days_elapsed: int
    overdue: bool = Field(description="Sin respuesta y con el plazo vencido, o respondida tarde")
    created_at: datetime


class ControlDuplicate(BaseModel):
    id: uuid.UUID
    document_masked: str = Field(examples=["CC ****0101"])
    support_type: str
    support_type_label: str
    entity_name: str = Field(description="Entidad que registró de todas formas")
    decided_by_email: str | None = Field(None, description="Quién firmó la justificación")
    justification: str
    decided_at: datetime | None
    attempted_delivery_folio: str | None
    previous_delivery_folio: str
    previous_entity_name: str


class RevealIn(BaseModel):
    reason: str = Field(min_length=1, max_length=500, examples=["Verificación de la disputa REP-2026-000045"])

    @field_validator("reason")
    @classmethod
    def _not_blank(cls, value: str) -> str:
        value = value.strip()
        if len(value) < 5:
            raise ValueError("Escriba el motivo para ver la identidad (mínimo 5 caracteres).")
        return value


class RevealOut(BaseModel):
    record_type: Literal["entrega", "solicitud", "duplicado"]
    record_id: str
    full_name: str | None
    doc_type: str
    doc_number: str | None
    phone: str | None
    accessed_at: datetime
    message: str = Field(examples=["Este acceso quedó en la bitácora con su usuario, la fecha y el motivo."])
