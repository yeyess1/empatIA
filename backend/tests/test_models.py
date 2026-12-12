"""Smoke test del modelo de datos: los modelos importan y la semilla de catálogos está cargada (BD real del .env)."""

from sqlalchemy import func, select

from app.db.session import SessionLocal
from app.models import Comuna, Municipality


def test_models_import():
    import app.models as models

    assert len(models.__all__) == 20


def test_catalogs_seeded():
    with SessionLocal() as db:
        assert db.scalar(select(func.count()).select_from(Municipality)) >= 3
        per_city = dict(
            db.execute(select(Comuna.municipality_code, func.count()).group_by(Comuna.municipality_code)).all()
        )
    assert {"66001", "17001", "76001"} <= per_city.keys()
    assert all(n > 0 for n in per_city.values())
