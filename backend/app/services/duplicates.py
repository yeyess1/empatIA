"""Regla de duplicados (docs/modelo-datos.md, tabla duplicate_alert).

Duplicado = misma `person_key` + mismo `support_type` + entrega previa con `status <> 'cancelled'`.
La usan los lotes (por fila) y las entregas individuales antes de registrar.
"""

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Delivery


def find_previous_delivery(db: Session, person_key: str, support_type: str) -> Delivery | None:
    """Entrega previa vigente más reciente del mismo tipo para la persona, o None.

    Usa el índice (person_key, support_type). No crea la alerta: eso lo decide quien llama.
    """
    stmt = (
        select(Delivery)
        .where(
            Delivery.person_key == person_key,
            Delivery.support_type == support_type,
            Delivery.status != "cancelled",
        )
        .order_by(Delivery.delivered_at.desc(), Delivery.created_at.desc())
        .limit(1)
    )
    return db.scalars(stmt).first()


def find_previous_deliveries(
    db: Session, pairs: set[tuple[str, str]]
) -> dict[tuple[str, str], Delivery]:
    """Versión en bloque de `find_previous_delivery` (misma regla) para lotes de miles de filas.

    Devuelve {(person_key, support_type): entrega vigente más reciente} solo para los pares con duplicado.
    """
    if not pairs:
        return {}
    keys = sorted({pk for pk, _ in pairs})
    types = sorted({st for _, st in pairs})
    found: dict[tuple[str, str], Delivery] = {}
    for start in range(0, len(keys), 1000):
        stmt = (
            select(Delivery)
            .where(
                Delivery.person_key.in_(keys[start:start + 1000]),
                Delivery.support_type.in_(types),
                Delivery.status != "cancelled",
            )
            .order_by(Delivery.delivered_at.desc(), Delivery.created_at.desc())
        )
        for d in db.scalars(stmt):
            pair = (d.person_key, d.support_type)
            if pair in pairs and pair not in found:
                found[pair] = d
    return found
