"""Puntos de atención presencial sugeridos (Weber multi-punto sobre la encuesta TIC del MinTIC)."""

from typing import Annotated, Literal

from pydantic import BaseModel, Field


class PresentialDepartmentOut(BaseModel):
    department_name: str
    municipalities: int = Field(description="Municipios con problemas TIC reportados")
    mentions: int = Field(description="Menciones totales en la encuesta TIC")


class PresentialOptimizeIn(BaseModel):
    department_name: str = Field(min_length=1, examples=["RISARALDA"])
    points: int = Field(ge=1, le=10, description="Número de puntos presenciales a ubicar (1 a 10)")


class PointGeometry(BaseModel):
    type: Literal["Point"] = "Point"
    coordinates: list[float] = Field(min_length=2, max_length=2, description="[lon, lat] en EPSG:4326")


class ServicePointProperties(BaseModel):
    kind: Literal["service_point"]
    rank: int
    nearest_municipality_code: str
    nearest_municipality_name: str
    municipalities_served: int
    mentions_served: int
    new_requests_served: int
    weight_served: float
    weighted_mean_distance_km: float
    max_distance_km: float


class MunicipalityProperties(BaseModel):
    kind: Literal["municipality"]
    divipola_code: str
    municipality_name: str
    mentions: int
    new_requests: int
    weight: float
    assigned_rank: int
    distance_km: float


PresentialProperties = Annotated[
    ServicePointProperties | MunicipalityProperties, Field(discriminator="kind")
]


class PresentialFeature(BaseModel):
    type: Literal["Feature"] = "Feature"
    geometry: PointGeometry
    properties: PresentialProperties


class PresentialWeights(BaseModel):
    mentions: float
    new_requests: float


class PresentialSummary(BaseModel):
    department_name: str
    points_requested: int
    points_used: int
    municipalities: int
    total_mentions: int
    total_new_requests: int
    objective_weighted_km: float
    weighted_mean_distance_km: float
    baseline_weighted_mean_distance_km: float = Field(description="Un solo punto en la capital departamental")
    improvement_pct: float
    iterations: int
    method: str
    weights: PresentialWeights


class PresentialFeatureCollection(BaseModel):
    type: Literal["FeatureCollection"] = "FeatureCollection"
    features: list[PresentialFeature]
    summary: PresentialSummary
