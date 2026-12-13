"""Schemas del registro individual de entregas (Vista 2.6), alertas de duplicado e inicio de la entidad."""

import datetime as dt
import uuid
from datetime import date, datetime
from typing import Any, Literal

from pydantic import BaseModel, Field, field_validator

from app.models.common import SUPPORT_TYPES

SupportType = Literal[SUPPORT_TYPES]  # type: ignore[valid-type]
DeliveryStatus = Literal["active", "confirmed", "disputed", "cancelled"]
LegalBasis = Literal["public", "A", "B"]


class LabeledCode(BaseModel):
    code: str = Field(examples=["transfer"])
    label: str = Field(examples=["Transferencia"])


class MunicipalityRef(BaseModel):
    code: str = Field(examples=["66001"])
    name: str = Field(examples=["Pereira"])


# --- Encabezado y programas («Mi entidad») ---------------------------------------------------


class AgreementOut(BaseModel):
    id: uuid.UUID
    number: str = Field(examples=["045-2026"])
    public_entity_id: uuid.UUID
    public_entity_name: str = Field(examples=["Alcaldía de Pereira"])
    valid_from: date
    valid_to: date
    days_to_expire: int = Field(description="Días que faltan para que venza (negativo si ya venció)")
    scope_municipalities: list[MunicipalityRef]
    scope_support_types: list[LabeledCode]


class ProgramOut(BaseModel):
    id: uuid.UUID
    name: str = Field(examples=["Fundación Ejemplo – Transferencia solidaria Pereira"])
    support_types: list[LabeledCode]
    municipalities: list[MunicipalityRef]
    comuna_ids: list[uuid.UUID] | None = Field(None, description="NULL = todas las comunas de los municipios")
    amount_per_person_cop: int | None = Field(None, examples=[500000])
    slots: int | None = None
    valid_from: date | None = None
    valid_to: date | None = None


class MyEntityOut(BaseModel):
    id: uuid.UUID
    name: str = Field(examples=["Fundación Ejemplo"])
    kind: str = Field(examples=["foundation"])
    kind_label: str = Field(examples=["Fundación"])
    legal_basis: LegalBasis | None = Field(description="Base legal con la que registra entregas (None = no habilitada)")
    legal_basis_label: str | None = Field(None, examples=["Ruta A · Encargada por convenio"])
    header: str = Field(
        description="Encabezado automático listo para mostrar",
        examples=["Fundación Ejemplo · Encargada de la Alcaldía de Pereira · Convenio N.° 045-2026 · "
                  "Vigente hasta 31/03/2027"],
    )
    requires_consent: bool = Field(description="Ruta B: el formulario debe pedir la autorización del titular")
    agreement: AgreementOut | None = Field(None, description="Solo Ruta A: convenio vigente")
    programs: list[ProgramOut] = Field(description="Programas abiertos de la entidad")


class EntitySummaryOut(BaseModel):
    """Cifras de «Inicio de la entidad» (Vista 2.3)."""

    deliveries: int = Field(description="Entregas registradas (sin contar canceladas)")
    total_amount_cop: int = Field(description="Suma solo de las entregas con valor")
    in_kind_deliveries: int = Field(0, description="Entregas en especie sin valor (no suman pesos)")
    active_programs: int
    duplicates_avoided: int = Field(description="Alertas de duplicado canceladas por la entidad")
    pending_duplicate_alerts: int
    open_disputes: int = Field(description="Disputas «No lo recibí» abiertas sobre sus entregas")
    pending_requests: int = Field(description="Solicitudes ciudadanas a sus programas por revisar")
    agreement_days_to_expire: int | None = Field(None, description="Solo Ruta A")


# --- Registro de una entrega -----------------------------------------------------------------


class ConsentIn(BaseModel):
    """Evidencia de la autorización del titular (solo Ruta B)."""

    medium: str = Field(min_length=1, max_length=120, examples=["Formato físico firmado"])
    date: dt.date = Field(description="Fecha en que el titular autorizó")
    support_code: str = Field(min_length=1, max_length=60, examples=["AUT-2026-0153"])
    collected_by: str | None = Field(None, max_length=120, examples=["Gestor de campo"])
    custody_declared: bool = Field(description="Declara que la entidad custodia el soporte de la autorización")


class DuplicateResolutionIn(BaseModel):
    alert_id: uuid.UUID
    action: Literal["register"]
    justification: str = Field(max_length=1000, examples=["Segundo desembolso aprobado por comité del 30/10/2026"])

    @field_validator("justification")
    @classmethod
    def _not_blank(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Escriba la justificación para registrar de todas formas.")
        return value


class DeliveryCreateIn(BaseModel):
    program_id: uuid.UUID
    beneficiary_kind: Literal["natural_person", "public_entity", "organization"] = "natural_person"
    doc_type: Literal["CC", "CE", "PPT", "PEP"] = "CC"
    doc_number: str = Field(min_length=1, max_length=30, examples=["1088000101"])
    support_type: SupportType
    amount_cop: int | None = Field(
        None, examples=[800000],
        description="Obligatorio en transfer, rent y credit. Opcional en humanitarian_kit, repair y other.",
    )
    in_kind: bool = Field(
        False, description="Donación en especie sin valor estimado (solo humanitarian_kit, repair y other): "
                           "amount_cop debe ir vacío.",
    )
    delivered_at: date
    details: dict[str, Any] = Field(
        default_factory=dict,
        description=(
            "Campos por tipo de apoyo. transfer: medium (bank|digital_wallet|money_order), transaction_number · "
            "working_capital: intended_use · rent: monthly_amount_cop, months · repair: repaired_item, "
            "materials? · credit: interest_rate, term_months, financial_institution · "
            "humanitarian_kit: contents · tax_relief: tax, period · "
            "other: specification (máx. 80), description (máx. 500), unit?"
        ),
        examples=[{"medium": "digital_wallet", "transaction_number": "NQ-88412093"}],
    )
    municipality_code: str = Field(pattern=r"^\d{5}$", examples=["66001"])
    zone: Literal["urban", "rural"]
    comuna_id: uuid.UUID
    neighborhood: str | None = Field(None, max_length=120, examples=["Lago Uribe"])
    receipt_code: str | None = Field(None, max_length=60, examples=["RC-2026-1187"])
    consent: ConsentIn | None = Field(None, description="Obligatorio solo en Ruta B")
    duplicate_resolution: DuplicateResolutionIn | None = Field(
        None, description="Para «Registrar de todas formas» tras una alerta de duplicado (409)"
    )


class DuplicateAlertOut(BaseModel):
    """Respuesta 409: hay una entrega previa del mismo tipo. No revela folio, entidad ni monto previos."""

    alert_id: uuid.UUID
    message: str = Field(examples=["Esta persona ya recibió este tipo de apoyo."])
    support_type: SupportType
    support_type_label: str = Field(examples=["Transferencia"])
    document_masked: str = Field(examples=["CC ****0101"])
    options: list[Literal["cancel", "register"]] = Field(examples=[["cancel", "register"]])


class AlertDecisionOut(BaseModel):
    alert_id: uuid.UUID
    decision: Literal["pending", "cancelled", "registered_justified"]
    decision_label: str = Field(examples=["Cancelada (duplicado evitado)"])
    decided_at: datetime | None
    message: str = Field(examples=["No se creó el registro. Sumamos un duplicado evitado."])


class DeliveryOut(BaseModel):
    id: uuid.UUID
    folio: str = Field(examples=["ENT-2026-005013"])
    document_masked: str = Field(examples=["CC ****0101"])
    beneficiary_kind: str
    beneficiary_kind_label: str = Field(examples=["Persona natural"])
    program_id: uuid.UUID
    program_name: str
    support_type: SupportType
    support_type_label: str = Field(examples=["Kit humanitario"])
    amount_cop: int | None = Field(description="null si es en especie o no se indicó")
    in_kind: bool = Field(False, description="Donación en especie sin valor estimado")
    delivered_at: date
    details: dict[str, Any]
    department_name: str = Field(examples=["Risaralda"])
    municipality_code: str
    municipality_name: str = Field(examples=["Pereira"])
    zone: str
    zone_label: str = Field(examples=["Urbana"])
    comuna_id: uuid.UUID
    comuna_name: str = Field(examples=["Centro"])
    neighborhood: str | None
    receipt_code: str | None
    legal_basis: LegalBasis
    legal_basis_label: str = Field(examples=["Ruta A · Encargada por convenio"])
    legal_header: str = Field(examples=["Fundación Ejemplo · Encargada de la Alcaldía de Pereira · "
                                        "Convenio N.° 045-2026 · Vigente hasta 31/03/2027"])
    agreement_number: str | None = Field(None, examples=["045-2026"])
    status: DeliveryStatus
    status_label: str = Field(examples=["Registrada"])
    duplicate_justification: str | None = Field(
        None, description="Si se registró pese a una alerta de duplicado, la justificación"
    )
    batch_id: uuid.UUID | None = None
    created_at: datetime


class DeliveryListItem(BaseModel):
    id: uuid.UUID
    folio: str = Field(examples=["ENT-2026-005013"])
    document_masked: str = Field(examples=["CC ****0101"])
    program_id: uuid.UUID
    program_name: str
    support_type: SupportType
    support_type_label: str
    amount_cop: int | None
    in_kind: bool = False
    delivered_at: date
    municipality_name: str
    comuna_name: str
    legal_basis: LegalBasis
    status: DeliveryStatus
    status_label: str
    from_batch: bool = Field(description="Vino de una carga masiva")


class DeliveryPage(BaseModel):
    items: list[DeliveryListItem]
    total: int
    limit: int
    offset: int
