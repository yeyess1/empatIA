"""Schemas de la consulta ciudadana sin cuenta y «Mi espacio» (Flujo 1, Vistas 1.1 y 1.2).

Nunca incluyen person_key, el documento completo ni datos de la bóveda.
"""

import uuid
from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, Field


class ConsultaIn(BaseModel):
    doc_type: Literal["CC", "CE", "PPT", "PEP"] = Field("CC", description="Tipo de documento")
    doc_number: str = Field(min_length=3, max_length=20, examples=["1088000101"])
    issue_date: date = Field(description="Fecha de expedición del documento (AAAA-MM-DD)",
                             examples=["2005-03-14"])


class CitizenDelivery(BaseModel):
    folio: str = Field(examples=["ENT-2026-004512"])
    support_type: str = Field(examples=["transfer"])
    support_type_label: str = Field(examples=["Transferencia"])
    amount_cop: int | None = Field(examples=[1000000])
    in_kind: bool = Field(False, description="Donación en especie sin valor estimado: mostrar «En especie»")
    delivered_at: date
    entity_name: str = Field(examples=["Alcaldía de Pereira"])
    program_name: str
    status: Literal["active", "confirmed", "disputed", "cancelled"]
    status_label: str = Field(examples=["Recibido"])
    can_confirm: bool = Field(description="Mostrar «Sí lo recibí»")
    can_dispute: bool = Field(description="Mostrar «No lo recibí»")


class CitizenRequest(BaseModel):
    folio: str = Field(examples=["SOL-2026-000123"])
    status: str = Field(examples=["in_review"])
    status_label: str = Field(examples=["En revisión"])
    support_type: str = Field(examples=["working_capital"])
    support_type_label: str = Field(examples=["Capital de trabajo"])
    created_at: datetime
    program_name: str | None = Field(None, examples=["Reactívate Pereira – Capital de trabajo"])
    entity_name: str | None = Field(None, examples=["Alcaldía de Pereira"])
    updated_at: datetime | None = Field(None, description="Último cambio de estado (fecha y hora)")
    desired_benefit: str | None = Field(None, description="Beneficio que la persona pidió (opcional)")
    status_note: str | None = Field(None, description="Nota de la última decisión (p. ej. motivo del rechazo)")


class CitizenReport(BaseModel):
    folio: str = Field(examples=["REP-2026-000045"])
    kind: str = Field(examples=["not_received"])
    kind_label: str = Field(examples=["No lo recibí"])
    status: str = Field(examples=["received"])
    status_label: str = Field(examples=["Recibido"])
    created_at: datetime


class CitizenProductiveUnit(BaseModel):
    folio: str = Field(examples=["REG-2026-000456"])
    trade: str = Field(examples=["juices"])
    trade_label: str = Field(examples=["Jugos"])
    comuna: str = Field(examples=["Centro"])
    id: uuid.UUID | None = Field(None, description="Para `productive_unit_id` del borrador de solicitud")
    municipality_code: str | None = Field(None, examples=["66001"])
    losses: list[str] = Field(default_factory=list, description="Afectación declarada en el registro")


class CitizenSpace(BaseModel):
    """«Mi espacio»: lo que la persona tiene a su nombre."""

    masked: str = Field(examples=["CC ****0101"])
    registered: bool = Field(description="Tiene registro en EmpatIA")
    deliveries: list[CitizenDelivery]
    requests: list[CitizenRequest]
    reports: list[CitizenReport] = Field(description="Reportes hechos con datos (no los anónimos sin persona)")
    productive_units: list[CitizenProductiveUnit] = Field(description="Vacío si no está registrado")
    session_expires_at: datetime = Field(description="Vencimiento de la sesión (15 minutos desde la consulta)")


class ConsultaOut(CitizenSpace):
    citizen_token: str = Field(description="Enviar como `Authorization: Bearer <token>` a Mi espacio. Dura 15 min")
    token_type: Literal["bearer"] = "bearer"
