"""Entregas en especie: valor obligatorio u opcional según el tipo, y totales que no suman las en especie.

Pruebas de reglas puras: no necesitan base de datos.
"""

import uuid
from datetime import date
from types import SimpleNamespace

import pytest
from sqlalchemy import CheckConstraint

from app.models.deliveries import Delivery
from app.schemas.dashboard import GroupBar, Indicators
from app.schemas.deliveries import DeliveryCreateIn, EntitySummaryOut
from app.services.dashboard import Scope, _delivery_groups_sql, _summary, in_kind_text
from app.services.delivery_rules import OPTIONAL_AMOUNT_TYPES, delivery_amount_errors


@pytest.mark.parametrize("support_type", ["transfer", "rent", "credit", "working_capital", "tax_relief"])
def test_required_types_need_a_positive_value_and_cannot_be_in_kind(support_type):
    assert delivery_amount_errors(support_type, 500_000, False) == []
    assert delivery_amount_errors(support_type, None, False) == ["Indique el valor entregado."]
    assert delivery_amount_errors(support_type, 0, False) == ["El valor debe ser mayor que cero."]
    assert "no puede registrarse en especie" in delivery_amount_errors(support_type, None, True)[0]


@pytest.mark.parametrize("support_type", ["humanitarian_kit", "repair", "other"])
def test_optional_types_accept_value_empty_or_in_kind(support_type):
    assert support_type in OPTIONAL_AMOUNT_TYPES
    assert delivery_amount_errors(support_type, 250_000, False) == []
    assert delivery_amount_errors(support_type, None, False) == []  # vacío y sin marcar: se guarda igual
    assert delivery_amount_errors(support_type, None, True) == []  # en especie: valor NULL
    assert delivery_amount_errors(support_type, 0, False) == ["El valor debe ser mayor que cero."]


def test_in_kind_never_carries_a_value_not_even_zero():
    assert delivery_amount_errors("humanitarian_kit", 0, True) == [
        "Una donación en especie no lleva valor: deje el valor vacío."
    ]
    assert delivery_amount_errors("other", 300_000, True) == [
        "Una donación en especie no lleva valor: deje el valor vacío."
    ]


def test_create_schema_value_is_optional_and_in_kind_defaults_false():
    body = DeliveryCreateIn(
        program_id=uuid.uuid4(), doc_number="1088000101", support_type="humanitarian_kit",
        delivered_at=date(2026, 12, 1), details={"contents": "Mercado básico"}, municipality_code="66001",
        zone="urban", comuna_id=uuid.uuid4(), in_kind=True,
    )
    assert body.amount_cop is None and body.in_kind is True
    assert DeliveryCreateIn.model_fields["in_kind"].default is False


def test_model_has_in_kind_and_db_check_blocks_value_with_in_kind():
    assert "in_kind" in Delivery.__table__.c
    checks = {str(c.sqltext) for c in Delivery.__table__.constraints if isinstance(c, CheckConstraint)}
    assert "NOT in_kind OR amount_cop IS NULL" in checks


def test_totals_sum_only_values_and_count_in_kind_apart():
    sql, _ = _delivery_groups_sql(Scope(municipality=None, entity=None, support_type=None))
    assert "sum(d.amount_cop)" in sql  # SUM ignora los NULL de las entregas en especie
    assert "count(*) FILTER (WHERE d.in_kind) AS in_kind" in sql
    assert "in_kind_deliveries" in Indicators.model_fields
    assert "in_kind_deliveries" in GroupBar.model_fields
    assert EntitySummaryOut.model_fields["in_kind_deliveries"].default == 0


def test_summary_mentions_in_kind_deliveries_only_above_privacy_threshold():
    scope = Scope(municipality=SimpleNamespace(name="Pereira"), entity=None, support_type=None)
    assert _summary(scope, 360, 422_900_000, 0, in_kind=12).endswith("y 12 entregas en especie.")
    assert "en especie" not in _summary(scope, 360, 422_900_000, 0, in_kind=3)
    assert in_kind_text(1) == "1 entrega en especie"
