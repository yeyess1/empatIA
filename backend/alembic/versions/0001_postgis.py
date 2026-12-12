"""Habilita la extensión PostGIS (en el esquema `extensions` de Supabase).

Revision ID: 0001
Revises:
Create Date: 2026-12-12

"""
from typing import Sequence, Union

from alembic import op

revision: str = "0001"
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # En Supabase las extensiones viven en `extensions` (ya está en el search_path).
    op.execute("CREATE SCHEMA IF NOT EXISTS extensions")
    op.execute("CREATE EXTENSION IF NOT EXISTS postgis WITH SCHEMA extensions")


def downgrade() -> None:
    # Sin CASCADE: falla a propósito si aún hay columnas geométricas que dependan de PostGIS.
    op.execute("DROP EXTENSION IF EXISTS postgis")
