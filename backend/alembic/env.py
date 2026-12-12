"""Entorno de Alembic. Se conecta con DATABASE_URL_DIRECT (session pooler 5432), nunca con DATABASE_URL."""

from logging.config import fileConfig

from alembic import context
from geoalchemy2 import alembic_helpers
from sqlalchemy import create_engine
from sqlalchemy.pool import NullPool

from app.core.config import settings
import app.models  # noqa: F401  registra todos los modelos en Base.metadata
from app.db.base import Base
from app.models.common import VAULT_SCHEMA

config = context.config
if config.config_file_name is not None:
    fileConfig(config.config_file_name)

target_metadata = Base.metadata


# Esquemas que gestiona Alembic: public (None) y la bóveda. `auth`, `extensions`, etc. son de Supabase.
MANAGED_SCHEMAS = {None, "public", VAULT_SCHEMA}


def include_name(name, type_, parent_names):
    if type_ == "schema":
        return name in MANAGED_SCHEMAS
    return True


def include_object(obj, name, type_, reflected, compare_to):
    # auth.users solo está declarada para las FKs de app_user: nunca se crea ni se compara.
    if type_ == "table" and obj.schema not in MANAGED_SCHEMAS:
        return False
    return alembic_helpers.include_object(obj, name, type_, reflected, compare_to)


# Helpers de GeoAlchemy2: evitan índices espaciales duplicados y renderizan Geometry en las migraciones.
CONFIGURE_KWARGS = {
    "target_metadata": target_metadata,
    "include_schemas": True,
    "include_name": include_name,
    "include_object": include_object,
    "process_revision_directives": alembic_helpers.writer,
    "render_item": alembic_helpers.render_item,
}


def run_migrations_offline() -> None:
    context.configure(
        url=settings.database_url_direct,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
        **CONFIGURE_KWARGS,
    )
    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    connectable = create_engine(settings.database_url_direct, poolclass=NullPool)
    with connectable.connect() as connection:
        context.configure(connection=connection, **CONFIGURE_KWARGS)
        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
