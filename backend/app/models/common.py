"""Piezas compartidas por los modelos: columnas comunes, catálogos y folios."""

import uuid
from datetime import datetime

from sqlalchemy import Boolean, CheckConstraint, DateTime, Sequence, Table, Column, Uuid, func, text
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base

# auth.users es de Supabase: solo se declara para poder apuntarle FKs.
# alembic/env.py excluye el esquema `auth` del autogenerate.
auth_users = Table("users", Base.metadata, Column("id", Uuid, primary_key=True), schema="auth")

# Esquema no expuesto a la Data API donde vive la bóveda de identidad.
# (El esquema `vault` ya existe en Supabase y es de la extensión supabase_vault.)
VAULT_SCHEMA = "identity_vault"

# Catálogos (text + CHECK, ver docs/modelo-datos.md D5).
# "other" (migración 0004): apoyo fuera de la lista, con su especificación en delivery.details.
SUPPORT_TYPES = (
    "transfer", "working_capital", "rent", "repair", "credit", "humanitarian_kit", "tax_relief", "other",
)
CHANNELS = ("chat", "form", "field_agent")
USER_ROLES = ("entity_operator", "entity_admin", "entity_viewer", "control", "platform_admin")
REQUEST_STATUSES = (
    "received", "missing_evidence", "in_review", "info_pending", "approved", "rejected", "delivered",
)


def _sql_list(values: tuple[str, ...]) -> str:
    return ", ".join(f"'{v}'" for v in values)


def check_in(column: str, values: tuple[str, ...]) -> CheckConstraint:
    """CHECK column IN (...). Un NULL pasa el CHECK: la nulabilidad la define la columna."""
    return CheckConstraint(f"{column} IN ({_sql_list(values)})", name=column)


def check_subset(column: str, values: tuple[str, ...]) -> CheckConstraint:
    """CHECK para arreglos text[]: todos los elementos deben estar en el catálogo."""
    return CheckConstraint(f"{column} <@ ARRAY[{_sql_list(values)}]::text[]", name=column)


# Folios: una secuencia por tipo. La migración 0002 crea las secuencias.
FOLIO_SEQUENCES = {
    "REG": Sequence("reg_folio_seq", metadata=Base.metadata),
    "SOL": Sequence("sol_folio_seq", metadata=Base.metadata),
    "ENT": Sequence("ent_folio_seq", metadata=Base.metadata),
    "REP": Sequence("rep_folio_seq", metadata=Base.metadata),
    "LOTE": Sequence("lote_folio_seq", metadata=Base.metadata),
}


def folio_default(prefix: str, digits: int = 6):
    """Default de columna: p. ej. REG-2026-000456 (LOTE usa 4 dígitos)."""
    seq = FOLIO_SEQUENCES[prefix].name
    return text(
        f"'{prefix}-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('{seq}')::text, {digits}, '0')"
    )


def uuid_pk() -> Mapped[uuid.UUID]:
    return mapped_column(Uuid, primary_key=True, server_default=text("gen_random_uuid()"))


def created_at() -> Mapped[datetime]:
    return mapped_column(DateTime(timezone=True), nullable=False, server_default=text("now()"))


def updated_at() -> Mapped[datetime]:
    # Se actualiza al editar vía ORM (onupdate); no hay trigger en la BD.
    return mapped_column(
        DateTime(timezone=True), nullable=False, server_default=text("now()"), onupdate=func.now()
    )


def is_synthetic() -> Mapped[bool]:
    return mapped_column(Boolean, nullable=False, server_default=text("false"))
