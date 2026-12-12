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
