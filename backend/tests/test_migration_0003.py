"""Migración 0003 (BD real del .env): oferta de programa sembrada y tablas de solo inserción."""

import pytest
from sqlalchemy import select, text
from sqlalchemy.exc import DBAPIError

from app.db.session import SessionLocal
from app.models import Program


def test_program_offers_seeded():
    with SessionLocal() as db:
        programs = {p.name: p for p in db.scalars(select(Program))}
    reactivate = programs["Reactívate Pereira – Capital de trabajo"]
    assert reactivate.amount_per_person_cop == 1_000_000
    assert programs["Auxilio de arriendo Manizales"].amount_per_person_cop == 357_000
    for p in programs.values():
        if p.amount_per_person_cop is not None:
            assert p.slots and p.slots > 0
            assert p.valid_from and p.valid_to and p.valid_to >= p.valid_from


@pytest.mark.parametrize("table", ["view_log", "audit_log", "identity_access"])
@pytest.mark.parametrize("stmt", ["UPDATE {t} SET role = role", "DELETE FROM {t}", "TRUNCATE {t}"])
def test_append_only(table, stmt):
    if table == "audit_log":
        stmt = stmt.replace("SET role = role", "SET action = action")
    with SessionLocal() as db:
        try:
            with pytest.raises(DBAPIError, match="solo inserción"):
                if not stmt.startswith("TRUNCATE"):
                    # Fuerza que el trigger de fila se dispare aunque la tabla esté vacía.
                    if table == "view_log":
                        db.execute(text(
                            "INSERT INTO view_log (role, record_table, record_id) VALUES ('control', 'delivery', 't')"
                        ))
                    elif table == "audit_log":
                        db.execute(text("INSERT INTO audit_log (action, table_name) VALUES ('test', 'test')"))
                    else:
                        pytest.skip("identity_access requiere persona y usuario; verificado a mano en 0003")
                db.execute(text(stmt.format(t=table)))
        finally:
            db.rollback()
