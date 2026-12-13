"""«Beneficio deseado» (opcional) en la solicitud y estado explícito en Mi espacio. Sin base de datos."""

import uuid
from datetime import datetime, timezone

import pytest
from pydantic import ValidationError

from app.schemas.citizen import CitizenRequest
from app.schemas.requests import RequestSubmit


def _submit(**extra):
    return RequestSubmit(
        draft_id=uuid.uuid4(),
        phone="3104567890",
        consent={"accepted": True, "version": "solicitud-v1"},
        **extra,
    )


def test_desired_benefit_is_optional():
    assert _submit().desired_benefit is None


def test_desired_benefit_is_trimmed_and_blank_becomes_none():
    assert _submit(desired_benefit="  Una nevera  ").desired_benefit == "Una nevera"
    assert _submit(desired_benefit="   ").desired_benefit is None


def test_desired_benefit_max_length():
    with pytest.raises(ValidationError):
        _submit(desired_benefit="x" * 201)


def test_citizen_request_exposes_update_benefit_and_note():
    now = datetime(2026, 12, 13, 15, 40, tzinfo=timezone.utc)
    item = CitizenRequest(
        folio="SOL-2026-000098", status="approved", status_label="Aprobada",
        support_type="stall_replacement", support_type_label="Reposición de puesto",
        created_at=now, updated_at=now, desired_benefit="Una nevera", status_note=None,
    )
    data = item.model_dump(mode="json")
    assert data["updated_at"].startswith("2026-12-13T15:40")
    assert data["desired_benefit"] == "Una nevera"
    assert data["status_note"] is None
