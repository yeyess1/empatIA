"""Schemas de la carga masiva de entregas (lotes)."""

import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field


class BatchTotals(BaseModel):
    total: int = Field(description="Filas con datos en el archivo")
    ok: int = Field(description="Listas para registrar")
    error: int = Field(description="Con errores (no se registran)")
    duplicate: int = Field(description="Posibles duplicados (se deciden fila por fila)")


class BatchFileInfo(BaseModel):
    encoding: str | None = Field(None, description="utf-8, utf-8-sig o latin-1")
    delimiter: str | None = Field(None, description="; o ,")
    headers: list[str] = Field(default_factory=list, description="Encabezados tal como vienen en el archivo")


class BatchErrorRow(BaseModel):
    row: int = Field(description="Número de fila como en Excel (la fila 1 es el encabezado)")
    document_masked: str = Field(examples=["CC ****0101"])
    messages: list[str]


class BatchDuplicateRow(BaseModel):
    row: int
    document_masked: str = Field(examples=["CC ****0101"])
    support_type: str = Field(examples=["working_capital"])
    support_type_label: str = Field(examples=["Capital de trabajo"])
    reason: str = Field(examples=["Esta persona ya recibió este tipo de apoyo."])
    source: Literal["db", "file"] = Field(description="db: entrega ya registrada · file: repetida en el archivo")
    first_row: int | None = Field(None, description="Si source=file, la fila del archivo que repite")
    previous_folio: str | None = Field(
        None, description="Folio de la entrega previa, solo si es de la misma entidad"
    )
    decision: Literal["exclude", "register"] | None = Field(None, description="Se llena al confirmar")
    justification: str | None = None


class BatchConfirmation(BaseModel):
    deliveries_created: int
    duplicates_registered: int
    duplicates_excluded: int


class BatchOut(BaseModel):
    id: uuid.UUID
    folio: str = Field(examples=["LOTE-2026-0012"])
    status: Literal["validating", "previewed", "confirmed", "cancelled"]
    source: Literal["csv", "api", "mcp"]
    program_id: uuid.UUID | None
    created_at: datetime
    confirmed_at: datetime | None
    totals: BatchTotals
    file: BatchFileInfo
    column_mapping: dict[str, str | None] = Field(
        description="Mapeo usado {columna canónica: encabezado del archivo}"
    )
    suggested_mapping: dict[str, str | None] = Field(description="Mapeo sugerido por similitud de nombres")
    unmapped_headers: list[str] = Field(description="Encabezados del archivo que no se usaron")
    error_rows: list[BatchErrorRow]
    duplicate_rows: list[BatchDuplicateRow]
    confirmation: BatchConfirmation | None = Field(None, description="Resultado, solo si está confirmado")


class RowDecisionIn(BaseModel):
    row: int = Field(description="Número de fila del posible duplicado")
    action: Literal["exclude", "register"] = Field(description="exclude = excluir · register = registrar de todas formas")
    justification: str | None = Field(
        None, max_length=1000, description="Obligatoria si action=register; la verá el ente de control"
    )


class BatchConfirmIn(BaseModel):
    decisions: list[RowDecisionIn] = Field(
        default_factory=list,
        description="Decisión por cada posible duplicado. Los duplicados sin decisión se excluyen.",
    )
