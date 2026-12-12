"""Etiquetas en español de los catálogos internos (un solo lugar para toda la API)."""

from app.services.batches import SUPPORT_TYPE_LABELS

__all__ = [
    "SUPPORT_TYPE_LABELS", "DELIVERY_STATUS_LABELS", "REQUEST_STATUS_LABELS", "REPORT_STATUS_LABELS",
    "REPORT_KIND_LABELS", "TRADE_LABELS", "label",
]

# Lo que ve el ciudadano en «Mis apoyos» (Vista 1.2).
DELIVERY_STATUS_LABELS = {
    "active": "Recibido",
    "confirmed": "Confirmada",
    "disputed": "En disputa",
    "cancelled": "Cancelada",
}

REQUEST_STATUS_LABELS = {
    "received": "Recibida",
    "missing_evidence": "Faltan pruebas",
    "in_review": "En revisión",
    "info_pending": "Te pedimos información",
    "approved": "Aprobada",
    "rejected": "No aprobada",
    "delivered": "Entregada",
}

REPORT_STATUS_LABELS = {
    "received": "Recibido",
    "in_review": "En revisión",
    "referred": "Remitido al ente de control",
    "closed": "Cerrado",
}

REPORT_KIND_LABELS = {
    "not_received": "No lo recibí",
    "charge": "Me cobraron",
    "intermediary": "Intermediario",
    "conditioning": "Condicionamiento",
    "other": "Otro",
}

TRADE_LABELS = {
    "juices": "Jugos",
    "fruits": "Frutas",
    "food": "Comidas",
    "phone_minutes": "Minutos",
    "clothing": "Ropa",
    "other": "Otro",
}


def label(catalog: dict[str, str], code: str | None) -> str:
    """Etiqueta del código; si no existe, el código tal cual (nunca falla)."""
    return catalog.get(code or "", code or "")
