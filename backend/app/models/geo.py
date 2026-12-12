"""Geografía: municipios (DIVIPOLA) y comunas (sintéticas, ver D3)."""

import uuid
from datetime import datetime

from geoalchemy2 import Geometry, WKBElement
from sqlalchemy import CheckConstraint, ForeignKey, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base
from app.models.common import created_at, is_synthetic, uuid_pk


class Municipality(Base):
    __tablename__ = "municipality"
    __table_args__ = (CheckConstraint("divipola_code ~ '^[0-9]{5}$'", name="divipola_code"),)

    divipola_code: Mapped[str] = mapped_column(Text, primary_key=True)
    name: Mapped[str] = mapped_column(Text)
    department_code: Mapped[str] = mapped_column(Text)
    department_name: Mapped[str] = mapped_column(Text)
    geom: Mapped[WKBElement | None] = mapped_column(
        Geometry("MULTIPOLYGON", srid=4326, spatial_index=True), nullable=True
    )


class Comuna(Base):
    __tablename__ = "comuna"
    __table_args__ = (UniqueConstraint("municipality_code", "code"),)

    id: Mapped[uuid.UUID] = uuid_pk()
    municipality_code: Mapped[str] = mapped_column(ForeignKey("municipality.divipola_code"))
    code: Mapped[str] = mapped_column(Text)
    name: Mapped[str] = mapped_column(Text)
    centroid: Mapped[WKBElement] = mapped_column(Geometry("POINT", srid=4326, spatial_index=True))
    geom: Mapped[WKBElement] = mapped_column(Geometry("MULTIPOLYGON", srid=4326, spatial_index=True))
    is_synthetic: Mapped[bool] = is_synthetic()
    created_at: Mapped[datetime] = created_at()
