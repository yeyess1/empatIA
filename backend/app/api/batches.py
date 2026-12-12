"""Lotes: carga masiva de entregas por CSV (Flujo 8, Vista 2.4). Todo se filtra por la entidad del usuario."""

import uuid

from fastapi import APIRouter, Depends, File, Form, Header, HTTPException, Response, UploadFile, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_db, require_roles
from app.models import AppUser, Entity, Program
from app.schemas.batches import BatchConfirmIn, BatchOut
from app.services import batches as svc

router = APIRouter(prefix="/api/v1/lotes", tags=["lotes"])

operator = require_roles("entity_operator", "entity_admin")

_ERRORS = {
    401: {"description": "Sin sesión"},
    403: {"description": "Sin permisos o entidad no habilitada"},
    404: {"description": "Lote o programa no encontrado en su entidad"},
}


def _http(exc: svc.BatchError) -> HTTPException:
    return HTTPException(status_code=exc.status_code, detail=exc.message)


def _entity(db: Session, user: AppUser) -> Entity:
    entity = db.get(Entity, user.entity_id) if user.entity_id else None
    if entity is None:
        raise HTTPException(status.HTTP_403_FORBIDDEN, detail="Su usuario no está asociado a una entidad.")
    return entity


@router.post(
    "",
    response_model=BatchOut,
    status_code=status.HTTP_201_CREATED,
    summary="Subir un CSV de entregas y obtener la vista previa",
    responses={
        **_ERRORS,
        200: {"model": BatchOut, "description": "Idempotency-Key repetida: devuelve el lote ya creado"},
        409: {"description": "Idempotency-Key usada por otra entidad"},
        413: {"description": "Archivo demasiado grande"},
        422: {"description": "Archivo o mapeo de columnas no válido"},
    },
)
def upload_batch(
    response: Response,
    archivo: UploadFile = File(..., description="CSV (; o ,) en utf-8 o latin-1, máx. 5.000 filas"),
    program_id: uuid.UUID | None = Form(None, description="Programa por defecto de las filas"),
    column_mapping: str | None = Form(
        None, description='JSON {columna canónica: encabezado}, p. ej. {"numero_documento": "CEDULA"}'
    ),
    idempotency_key: str | None = Header(None, alias="Idempotency-Key"),
    user: AppUser = Depends(operator),
    db: Session = Depends(get_db),
):
    entity = _entity(db, user)
    content = archivo.file.read(svc.MAX_BYTES + 1)
    try:
        program = None
        if program_id is not None:
            program = db.scalars(
                select(Program).where(Program.id == program_id, Program.entity_id == entity.id)
            ).first()
            if program is None:
                raise svc.BatchError(404, "No encontramos ese programa en su entidad.")
        batch, created = svc.create_batch(
            db, user=user, entity=entity, program=program, content=content,
            column_mapping=svc.parse_mapping_json(column_mapping),
            idempotency_key=(idempotency_key or "").strip() or None,
        )
    except svc.BatchError as exc:
        raise _http(exc) from exc
    db.commit()
    if not created:
        response.status_code = status.HTTP_200_OK
    return svc.batch_summary(batch)


@router.get("/{batch_id}", response_model=BatchOut, summary="Resumen de un lote", responses=_ERRORS)
def read_batch(batch_id: uuid.UUID, user: AppUser = Depends(operator), db: Session = Depends(get_db)):
    try:
        return svc.batch_summary(svc.get_batch(db, batch_id, user.entity_id))
    except svc.BatchError as exc:
        raise _http(exc) from exc


@router.get(
    "/{batch_id}/errores.csv",
    response_class=Response,
    summary="Informe de errores y posibles duplicados (CSV, sin cédulas en claro)",
    responses={**_ERRORS, 200: {"content": {"text/csv": {}}, "description": "CSV separado por ;"}},
)
def batch_errors_csv(batch_id: uuid.UUID, user: AppUser = Depends(operator), db: Session = Depends(get_db)):
    try:
        batch = svc.get_batch(db, batch_id, user.entity_id)
    except svc.BatchError as exc:
        raise _http(exc) from exc
    # BOM para que Excel en español abra bien las tildes.
    return Response(
        content="﻿" + svc.errors_csv(batch),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{batch.folio}-errores.csv"'},
    )


@router.post(
    "/{batch_id}/confirmar",
    response_model=BatchOut,
    summary="Confirmar el lote: registra las entregas y decide los duplicados",
    responses={
        **_ERRORS,
        409: {"description": "El lote no se puede confirmar en su estado actual"},
        422: {"description": "Decisión no válida (p. ej. registrar sin justificación)"},
    },
)
def confirm_batch(
    batch_id: uuid.UUID,
    body: BatchConfirmIn,
    user: AppUser = Depends(operator),
    db: Session = Depends(get_db),
):
    try:
        batch = svc.get_batch(db, batch_id, user.entity_id, for_update=True)
        svc.confirm_batch(
            db, batch,
            [svc.RowDecision(row=d.row, action=d.action, justification=d.justification) for d in body.decisions],
            user,
        )
    except svc.BatchError as exc:
        db.rollback()
        raise _http(exc) from exc
    db.commit()
    return svc.batch_summary(batch)
