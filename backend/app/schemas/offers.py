"""Ofertas de apoyo publicadas por una entidad (Flujo 11, Vistas 2.8 y 2.9)."""

import uuid
from datetime import date

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.requests import NamedCode, NamedId, SupportTypeInfo


class OfferCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str = Field(min_length=3, max_length=160, examples=["Capital de trabajo para comerciantes del Centro y Cuba"])
    support_type: str = Field(examples=["working_capital"])
    amount_per_person_cop: int = Field(gt=0, le=100_000_000, examples=[1_200_000])
    slots: int = Field(gt=0, le=100_000, examples=[200])
    municipality_code: str = Field(pattern=r"^[0-9]{5}$", examples=["66001"])
    comuna_ids: list[uuid.UUID] | None = Field(None, description="null o vacío = todo el municipio")
    valid_from: date = Field(examples=["2026-12-15"])
    valid_to: date = Field(examples=["2027-01-31"])
    budget_cop: int | None = Field(None, ge=0, description="Si no se envía: monto por persona × cupos")


class OfferPatch(BaseModel):
    model_config = ConfigDict(extra="forbid")

    is_open: bool | None = None
    slots: int | None = Field(None, gt=0, le=100_000)
    valid_to: date | None = None


class OfferOut(BaseModel):
    id: uuid.UUID
    name: str
    support_types: list[SupportTypeInfo]
    amount_per_person_cop: int | None
    slots: int | None
    slots_taken: int = Field(description="Entregas no canceladas registradas en este programa")
    budget_cop: int | None
    municipalities: list[NamedCode]
    comunas: list[NamedId] | None = Field(description="null = todo el municipio")
    coverage_label: str = Field(examples=["Comunas: Centro, Cuba"])
    valid_from: date | None
    valid_to: date | None
    is_open: bool
    status: str = Field(description="published | scheduled | closed | expired", examples=["scheduled"])
    status_label: str = Field(examples=["Programada (abre el 15/12/2026)"])


class SuggestionOut(BaseModel):
    document_masked: str = Field(examples=["CC ****0303"])
    comuna: NamedId
    trade: str = Field(examples=["Jugos"])
    formality: str = Field(examples=["Informal"])
    estimated_loss_range: str = Field(examples=["Entre $5.000.000 y $20.000.000"])
    losses: list[str] = Field(examples=[["Puesto o local", "Mercancía"]])
    registration_folio: str = Field(examples=["REG-2026-000231"])
    score: int = Field(description="Puntaje de prioridad (mayor = primero)")
    reason: str = Field(examples=["Declaró pérdidas entre $5 y $20 millones (puesto y mercancía) y no ha recibido apoyos."])


class SuggestionsOut(BaseModel):
    offer_id: uuid.UUID
    total_candidates: int
    suggestions: list[SuggestionOut]
    note: str = Field(examples=["Solo es una sugerencia: la entidad decide a quién apoyar."])
