"""Tablero público «Cómo se usan los recursos» (Flujo 7, Módulo 4).

Protección: solo agregados por comuna. Todo conteo de personas < 10 (tras aplicar los filtros) va
como `value: null` y `suppressed: true`; el front muestra «<10». Si un grupo se suprime, su monto también.
"""

import uuid
from typing import Any, Literal

from pydantic import BaseModel, Field


class Metric(BaseModel):
    """Cifra protegida. `display` ya viene listo para mostrar («360», «$ 422,9 M» o «<10»)."""

    value: int | None = Field(description="null si el grupo tiene menos de 10 personas", examples=[360])
    suppressed: bool = Field(examples=[False])
    display: str = Field(examples=["360"])


class OptionOut(BaseModel):
    value: str
    label: str


class DashboardFilters(BaseModel):
    municipio: str | None = Field(None, description="Código DIVIPOLA aplicado", examples=["66001"])
    municipio_name: str | None = Field(None, examples=["Pereira"])
    entidad: uuid.UUID | None = None
    entidad_name: str | None = None
    tipo: str | None = Field(None, examples=["working_capital"])
    tipo_label: str | None = Field(None, examples=["Capital de trabajo"])
    comuna: uuid.UUID | None = Field(None, description="Id de la comuna aplicada")
    comuna_name: str | None = Field(None, examples=["Centro"])


class FilterOptions(BaseModel):
    municipalities: list[OptionOut]
    entities: list[OptionOut] = Field(
        description="Solo las entidades que operan en el municipio o comuna elegidos (entregas o programas allí)")
    support_types: list[OptionOut]
    comunas: list[OptionOut] = Field(
        default_factory=list, description="Comunas del municipio elegido; vacío si no se eligió municipio")


class Indicators(BaseModel):
    people_supported: Metric = Field(description="Personas distintas con al menos una entrega no cancelada")
    money_delivered_cop: Metric = Field(description="Suma solo de las entregas con valor (las en especie no suman)")
    in_kind_deliveries: Metric = Field(description="Entregas en especie sin valor estimado, contadas aparte")
    registered_total: Metric = Field(description="Comerciantes registrados (no cambia con entidad ni tipo)")
    registered_formal: Metric
    registered_informal: Metric
    registered_without_support: Metric = Field(description="Brecha: registrados sin ninguna entrega con los filtros")
    duplicates_avoided: Metric = Field(description="Alertas de duplicado en que la entidad canceló la entrega")
    affected_attended_pct: float | None = Field(None, description="Siempre null por ahora: no hay datos del RUD")
    affected_attended_note: str = Field(examples=["Sin datos RUD: aún no hay censo oficial de afectados."])


class GroupBar(BaseModel):
    key: str = Field(description="Código del tipo de apoyo o id de la entidad")
    label: str
    people: Metric
    amount_cop: Metric
    in_kind_deliveries: Metric = Field(description="Entregas en especie del grupo (no suman pesos)")


class ProgramBudget(BaseModel):
    program_id: uuid.UUID
    name: str
    entity_name: str
    budget_cop: int | None = Field(description="Presupuesto público del programa")
    delivered_cop: Metric
    people: Metric
    executed_pct: float | None = Field(None, description="Entregado ÷ presupuesto × 100 (null si se suprime)")


class ComunaRow(BaseModel):
    comuna_id: uuid.UUID
    code: str
    name: str
    municipality_code: str
    municipality_name: str
    people_supported: Metric
    amount_cop: Metric
    registered: Metric
    registered_without_support: Metric


class DashboardOut(BaseModel):
    summary: str = Field(examples=["En Pereira se han apoyado 360 personas con $ 422,9 millones."])
    filters: DashboardFilters
    options: FilterOptions
    indicators: Indicators
    by_support_type: list[GroupBar]
    by_entity: list[GroupBar]
    programs: list[ProgramBudget]
    comunas: list[ComunaRow]
    k_threshold: int = Field(10, description="Grupos con menos de este número de personas se muestran «<10»")
    privacy_note: str


class ComunaFeatureProperties(BaseModel):
    comuna_id: uuid.UUID
    name: str
    municipality_code: str
    municipality_name: str
    people_supported: int | None
    people_supported_suppressed: bool
    amount_cop: int | None
    registered: int | None
    registered_suppressed: bool
    registered_without_support: int | None
    registered_without_support_suppressed: bool
    label: str = Field(examples=["Centro: 51 personas apoyadas con $ 40,2 millones"])


class ComunaFeature(BaseModel):
    type: Literal["Feature"] = "Feature"
    geometry: dict[str, Any]
    properties: ComunaFeatureProperties


class ComunaFeatureCollection(BaseModel):
    type: Literal["FeatureCollection"] = "FeatureCollection"
    features: list[ComunaFeature]
