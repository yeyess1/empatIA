"""Schemas del registro único del comerciante (Vista 1.5), catálogos y municipios.

El mismo payload lo envían el formulario y el chat (campo `origin`). Las reglas que cruzan campos
(formal/informal, «otro» oficio, comuna del municipio) las valida el servicio y responden 422 con
la misma forma de FastAPI: `{"detail": [{"loc": [...], "msg": "...", "type": "..."}]}`.
La respuesta nunca incluye person_key, el documento completo ni datos de la bóveda.
"""

import uuid
from datetime import date, datetime
from typing import Any, Literal

from pydantic import BaseModel, Field

DocType = Literal["CC", "CE", "PPT", "PEP"]
Formality = Literal["informal", "formal"]
Trade = Literal["juices", "fruits", "food", "phone_minutes", "clothing", "other"]
Modality = Literal["ambulant", "stationary", "semi_stationary"]
Loss = Literal["stand", "merchandise", "customers", "tools", "displaced"]
LossRange = Literal["lt_1m", "1m_5m", "5m_20m", "gt_20m"]


# --- Catálogos y municipios -----------------------------------------------------------------


class CatalogItem(BaseModel):
    value: str = Field(examples=["juices"])
    label: str = Field(examples=["Jugos"])


class CatalogsOut(BaseModel):
    trades: list[CatalogItem] = Field(description="Oficios")
    modalities: list[CatalogItem] = Field(description="Modalidad del informal")
    losses: list[CatalogItem] = Field(description="Qué perdió (selección múltiple)")
    loss_ranges: list[CatalogItem] = Field(description="Pérdida estimada en rangos")
    formalities: list[CatalogItem]
    doc_types: list[CatalogItem]
    support_types: list[CatalogItem] = Field(description="Tipos de apoyo")
    consent_version: str = Field(
        description="Versión vigente del texto de autorización; enviarla en consent.version",
        examples=["registro-v1"],
    )


class ComunaOut(BaseModel):
    id: uuid.UUID
    code: str = Field(examples=["04"])
    name: str = Field(examples=["Cuba"])
    centroid: list[float] | None = Field(
        None, description="[lon, lat] EPSG:4326. Solo con ?con_geometria=true", examples=[[-75.73, 4.79]]
    )
    geometry: dict[str, Any] | None = Field(
        None, description="Geometría GeoJSON (MultiPolygon, EPSG:4326). Solo con ?con_geometria=true"
    )


class MunicipalityOut(BaseModel):
    code: str = Field(description="Código DIVIPOLA", examples=["66001"])
    name: str = Field(examples=["Pereira"])
    department_name: str = Field(examples=["Risaralda"])
    comunas: list[ComunaOut]


# --- Registro --------------------------------------------------------------------------------


class IdentityIn(BaseModel):
    """Va a la bóveda cifrada (salvo tipo y últimos 4 dígitos, que quedan en la capa seudonimizada)."""

    doc_type: DocType = Field("CC", description="Tipo de documento")
    doc_number: str = Field(min_length=3, max_length=20, examples=["1088000202"])
    issue_date: date = Field(description="Fecha de expedición (AAAA-MM-DD)", examples=["2010-07-02"])
    full_name: str = Field(min_length=3, max_length=120, examples=["Jorge Iván Ramírez Ospina"])
    phone: str = Field(min_length=7, max_length=20, description="Celular colombiano (10 dígitos, empieza por 3)",
                       examples=["3104567890"])


class BusinessIn(BaseModel):
    formality: Formality = Field(examples=["informal"])
    trade: Trade = Field(description="Oficio (también para formales)", examples=["juices"])
    trade_other: str | None = Field(None, max_length=80, description="Obligatorio si trade = other")
    modality: Modality | None = Field(None, description="Obligatoria si es informal", examples=["ambulant"])
    nit: str | None = Field(None, max_length=20, description="NIT o RUT. Obligatorio si es formal")
    mercantile_registration: str | None = Field(None, max_length=30, description="Opcional (formal: basta el NIT o RUT)")
    business_address: str | None = Field(None, max_length=160, description="Dirección del local. Obligatoria si es formal")


class LocationIn(BaseModel):
    municipality_code: str = Field(description="DIVIPOLA (ver GET /api/v1/municipios)", examples=["66001"])
    comuna_id: uuid.UUID = Field(description="Comuna del municipio (ver GET /api/v1/municipios)")


class ImpactIn(BaseModel):
    losses: list[Loss] = Field(min_length=1, description="Qué perdió (al menos una opción)",
                               examples=[["stand", "merchandise"]])
    estimated_loss_range: LossRange = Field(examples=["1m_5m"])


class ConsentIn(BaseModel):
    accepted: bool = Field(description="Debe ser true: autorización de tratamiento de datos")
    version: str = Field(min_length=1, max_length=40, examples=["registro-v1"])


class RegistrationIn(BaseModel):
    """Mismo payload para formulario y chat. Si llega con token de un usuario de entidad, el origen
    queda como `field_agent` sin importar `origin`."""

    origin: Literal["form", "chat"] = Field("form", description="Canal del ciudadano")
    identity: IdentityIn
    business: BusinessIn
    location: LocationIn
    impact: ImpactIn
    consent: ConsentIn


class NamedRef(BaseModel):
    code: str = Field(examples=["66001"])
    name: str = Field(examples=["Pereira"])


class ComunaRef(BaseModel):
    id: uuid.UUID
    name: str = Field(examples=["Cuba"])


class BusinessSummary(BaseModel):
    formality: Formality
    formality_label: str = Field(examples=["Informal"])
    trade: Trade
    trade_label: str = Field(examples=["Jugos"], description="Si trade = other, el texto de trade_other")
    modality: Modality | None
    modality_label: str | None = Field(examples=["Ambulante"])
    losses: list[Loss]
    losses_labels: list[str] = Field(examples=[["Puesto o local", "Mercancía"]])
    estimated_loss_range: LossRange
    estimated_loss_range_label: str = Field(examples=["Entre $1.000.000 y $5.000.000"])


class RegistrationCertificate(BaseModel):
    """Constancia de registro (mismo diseño y sello que la constancia de solicitud)."""

    folio: str = Field(examples=["REG-2026-000456"])
    masked: str = Field(examples=["CC ****0202"])
    municipality: NamedRef
    comuna: ComunaRef
    business: BusinessSummary
    origin: Literal["form", "chat", "field_agent"]
    origin_label: str = Field(examples=["Chat"])
    consent_version: str
    created_at: datetime


class RegistrationOut(RegistrationCertificate):
    citizen_token: str = Field(
        description="Sesión ciudadana de 15 min para seguir a «¿Quieres pedir un apoyo ahora?» "
                    "(`Authorization: Bearer <token>`)"
    )
    token_type: Literal["bearer"] = "bearer"
    session_expires_at: datetime
