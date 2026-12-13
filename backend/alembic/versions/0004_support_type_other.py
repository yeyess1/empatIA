"""Tipo de apoyo «other» (Otro) en el catálogo cerrado de tipos.

Escrita a mano (autogenerate no compara CHECKs). Aditiva: el catálogo conserva todos los tipos
anteriores (working_capital y tax_relief siguen válidos para programas, solicitudes y entregas ya
registradas); solo se agrega 'other'. La especificación de «Otro» viaja en delivery.details
(specification, description, unit), así que no hay columnas nuevas.

Revision ID: 0004
Revises: 0003
Create Date: 2026-12-13 02:10:00

"""
from typing import Sequence, Union

from alembic import op

# revision identifiers, used by Alembic.
revision: str = '0004'
down_revision: Union[str, None] = '0003'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


OLD = "'transfer', 'working_capital', 'rent', 'repair', 'credit', 'humanitarian_kit', 'tax_relief'"
NEW = OLD + ", 'other'"

# (tabla, nombre del CHECK, plantilla de la condición)
CHECKS = (
    ("agreement", "ck_agreement_scope_support_types", "scope_support_types <@ ARRAY[{}]::text[]"),
    ("program", "ck_program_support_types", "support_types <@ ARRAY[{}]::text[]"),
    ("request", "ck_request_support_type", "support_type IN ({})"),
    ("delivery", "ck_delivery_support_type", "support_type IN ({})"),
    ("duplicate_alert", "ck_duplicate_alert_support_type", "support_type IN ({})"),
)


def _replace(values: str) -> None:
    for table, name, condition in CHECKS:
        op.drop_constraint(op.f(name), table, type_='check')
        op.create_check_constraint(op.f(name), table, condition.format(values))


def upgrade() -> None:
    _replace(NEW)


def downgrade() -> None:
    # Falla si ya hay filas con 'other': hay que reclasificarlas antes de bajar.
    _replace(OLD)
