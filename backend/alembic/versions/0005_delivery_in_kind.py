"""Entregas en especie: delivery.in_kind y valor opcional en kit humanitario, reparación y «Otro».

Escrita a mano. Aditiva: delivery.amount_cop ya admitía NULL; se agrega in_kind (por defecto false,
así las entregas existentes quedan igual) y un CHECK: una entrega en especie no lleva valor
(amount_cop NULL, nunca 0). Qué tipos exigen valor lo valida la API (delivery_rules.py).

Revision ID: 0005
Revises: 0004
Create Date: 2026-12-13 05:30:00

"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = '0005'
down_revision: Union[str, None] = '0004'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('delivery', sa.Column('in_kind', sa.Boolean(), server_default=sa.text('false'), nullable=False))
    op.create_check_constraint(op.f('ck_delivery_in_kind_amount'), 'delivery', 'NOT in_kind OR amount_cop IS NULL')


def downgrade() -> None:
    op.drop_constraint(op.f('ck_delivery_in_kind_amount'), 'delivery', type_='check')
    op.drop_column('delivery', 'in_kind')
