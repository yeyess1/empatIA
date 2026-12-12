"""Base declarativa común a todos los modelos (la usa Alembic para autogenerar)."""

from sqlalchemy.orm import DeclarativeBase


class Base(DeclarativeBase):
    pass
