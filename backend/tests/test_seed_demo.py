"""La semilla demo está cargada (BD real del .env): entidades clave y convenio 045-2026."""

from datetime import date

from sqlalchemy import select
from sqlalchemy.orm import aliased

from app.db.session import SessionLocal
from app.models import Agreement, Entity, Program


def test_key_entities_seeded():
    with SessionLocal() as db:
        rows = dict(db.execute(select(Entity.name, Entity.kind)).all())
        pending = db.scalar(select(Entity.validation_status).where(Entity.name == "Fundación Manos Unidas"))
    assert rows.get("Alcaldía de Pereira") == "public"
    assert rows.get("Fundación Ejemplo") == "foundation"
    assert rows.get("Procuraduría Provincial de Pereira") == "control_body"
    assert rows.get("EmpatIA Plataforma") == "platform"
    assert pending == "pending"


def test_agreement_045_2026_seeded():
    private, public = aliased(Entity), aliased(Entity)
    with SessionLocal() as db:
        row = db.execute(
            select(Agreement, private.name, public.name)
            .join(private, Agreement.private_entity_id == private.id)
            .join(public, Agreement.public_entity_id == public.id)
            .where(Agreement.number == "045-2026")
        ).one()
        programs = db.scalars(select(Program.name)).all()
    agreement, private_name, public_name = row
    assert (private_name, public_name) == ("Fundación Ejemplo", "Alcaldía de Pereira")
    assert agreement.valid_to == date(2027, 3, 31)
    assert "66001" in agreement.scope_municipalities
    assert {"transfer", "working_capital", "humanitarian_kit"} <= set(agreement.scope_support_types)
    assert "Reactívate Pereira – Capital de trabajo" in programs


def test_fundacion_ejemplo_has_kit_and_working_capital_programs():
    with SessionLocal() as db:
        rows = db.execute(
            select(Program.name, Program.support_types, Program.is_open)
            .join(Entity, Entity.id == Program.entity_id)
            .where(Entity.nit == "900845123-9")
        ).all()
    by_name = {name: (types, is_open) for name, types, is_open in rows}
    assert by_name["Fundación Ejemplo – Kit de reactivación para comerciantes"] == (["humanitarian_kit"], True)
    assert by_name["Fundación Ejemplo – Capital semilla"] == (["working_capital"], True)
    assert len([n for n in by_name if n == "Fundación Ejemplo – Capital semilla"]) == 1
