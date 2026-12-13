"""Tipo de apoyo «other» (Otro): catálogo, detalles obligatorios y reglas de programa y convenio.

Pruebas de reglas puras: no necesitan base de datos.
"""

from datetime import date
from types import SimpleNamespace

from app.models.common import SUPPORT_TYPES
from app.schemas.deliveries import DeliveryCreateIn
from app.services.deliveries import details_errors
from app.services.delivery_rules import find_covering_agreement, program_errors, support_type_label


def test_other_is_in_closed_catalog_without_dropping_old_types():
    assert "other" in SUPPORT_TYPES
    assert {"working_capital", "tax_relief", "transfer", "humanitarian_kit"} <= set(SUPPORT_TYPES)
    assert support_type_label("other") == "Otro"
    assert "other" in DeliveryCreateIn.model_fields["support_type"].annotation.__args__


def test_other_requires_specification_and_description():
    clean, errors = details_errors("other", {})
    assert clean == {}
    assert "Indique qué apoyo entregó." in errors
    assert "Describa el apoyo que entregó." in errors


def test_other_keeps_specification_description_and_optional_unit():
    clean, errors = details_errors("other", {
        "specification": " Herramientas de cocina ",
        "description": "Estufa industrial de dos puestos y juego de ollas",
        "unit": "1 estufa y 6 ollas",
        "extra": "no se guarda",
    })
    assert errors == []
    assert clean == {
        "specification": "Herramientas de cocina",
        "description": "Estufa industrial de dos puestos y juego de ollas",
        "unit": "1 estufa y 6 ollas",
    }


def test_other_rejects_too_long_texts_instead_of_cutting_them():
    _, errors = details_errors("other", {"specification": "x" * 81, "description": "y" * 501})
    assert "El apoyo entregado debe tener máximo 80 caracteres." in errors
    assert "La descripción debe tener máximo 500 caracteres." in errors
    clean, errors = details_errors("other", {"specification": "x" * 80, "description": "y" * 500})
    assert errors == [] and len(clean["description"]) == 500


def test_other_is_allowed_in_any_program_but_other_types_are_not():
    program = SimpleNamespace(name="Reactívate Pereira – Capital de trabajo", support_types=["working_capital"],
                              municipalities=["66001"])
    assert program_errors(program, "other", "66001", "Pereira") == []
    assert program_errors(program, "transfer", "66001", "Pereira") == [
        "El programa «Reactívate Pereira – Capital de trabajo» no entrega transferencia."
    ]


def test_other_is_covered_by_agreement_municipality_and_dates_only():
    agreement = SimpleNamespace(scope_municipalities=["66001"], scope_support_types=["transfer"],
                                valid_from=date(2026, 9, 1), valid_to=date(2027, 3, 31))
    on = date(2026, 12, 1)
    assert find_covering_agreement([agreement], "66001", "other", on) is agreement
    assert find_covering_agreement([agreement], "17001", "other", on) is None
    assert find_covering_agreement([agreement], "66001", "other", date(2027, 4, 1)) is None
    assert find_covering_agreement([agreement], "66001", "rent", on) is None
