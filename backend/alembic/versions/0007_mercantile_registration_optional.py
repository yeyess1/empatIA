"""Matrícula mercantil opcional para comerciantes formales (basta NIT/RUT y dirección).

Escrita a mano (Alembic no autogenera cambios de texto en CHECK). No destructiva: relaja el
CHECK ck_productive_unit_formality_fields; ninguna fila existente deja de cumplirlo.

Revision ID: 0007
Revises: 0006
Create Date: 2026-12-13

"""
from typing import Sequence, Union

from alembic import op

# revision identifiers, used by Alembic.
revision: str = '0007'
down_revision: Union[str, None] = '0006'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

TABLE = "productive_unit"
NAME = "ck_productive_unit_formality_fields"

NEW_RULE = (
    "(formality = 'formal' AND nit IS NOT NULL AND business_address IS NOT NULL)"
    " OR (formality = 'informal' AND modality IS NOT NULL)"
)
OLD_RULE = (
    "(formality = 'formal' AND nit IS NOT NULL AND mercantile_registration IS NOT NULL"
    " AND business_address IS NOT NULL)"
    " OR (formality = 'informal' AND modality IS NOT NULL)"
)


def upgrade() -> None:
    op.drop_constraint(op.f(NAME), TABLE, type_="check")
    op.create_check_constraint(op.f(NAME), TABLE, NEW_RULE)


def downgrade() -> None:
    # Falla si ya hay comerciantes formales sin matrícula (comportamiento esperado).
    op.drop_constraint(op.f(NAME), TABLE, type_="check")
    op.create_check_constraint(op.f(NAME), TABLE, OLD_RULE)
