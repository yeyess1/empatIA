"""Etiquetas en español de los catálogos internos (un solo lugar para toda la API)."""

from app.services.delivery_rules import SUPPORT_TYPE_LABELS

__all__ = [
    "SUPPORT_TYPE_LABELS", "DELIVERY_STATUS_LABELS", "REQUEST_STATUS_LABELS", "REPORT_STATUS_LABELS",
    "REPORT_KIND_LABELS", "TRADE_LABELS", "MODALITY_LABELS", "FORMALITY_LABELS", "LOSS_LABELS",
    "LOSS_RANGE_LABELS", "DOC_TYPE_LABELS", "ORIGIN_LABELS", "DELIVERY_STATUS_ENTITY_LABELS",
    "LEGAL_BASIS_LABELS", "ZONE_LABELS", "BENEFICIARY_KIND_LABELS", "ENTITY_KIND_LABELS",
    "DUPLICATE_DECISION_LABELS", "TRANSFER_MEDIUM_LABELS", "SUPPORT_TYPE_DESCRIPTIONS", "label",
]

# Lo que ve el ciudadano en «Mis apoyos» (Vista 1.2).
DELIVERY_STATUS_LABELS = {
    "active": "Recibido",
    "confirmed": "Confirmada",
    "disputed": "En disputa",
    "cancelled": "Cancelada",
}

# Explicación corta de cada tipo de apoyo (Vista 1.3 paso 2 y tarjetas de programas del chat).
SUPPORT_TYPE_DESCRIPTIONS = {
    "transfer": "Dinero que te consignan para tus gastos más urgentes.",
    "working_capital": "Dinero para volver a surtir tu negocio: mercancía, insumos o herramientas.",
    "rent": "Ayuda para pagar el arriendo del local o del puesto por unos meses.",
    "repair": "Dinero o materiales para arreglar el local o el puesto dañado.",
    "credit": "Préstamo con condiciones favorables que se devuelve por cuotas.",
    "humanitarian_kit": "Mercado y artículos de aseo para tu hogar.",
    "tax_relief": "Descuento o plazo en impuestos municipales para tu negocio.",
    "other": "Otro apoyo que la entidad describe al registrarlo.",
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

MODALITY_LABELS = {
    "ambulant": "Ambulante",
    "stationary": "Estacionario",
    "semi_stationary": "Semiestacionario",
}

FORMALITY_LABELS = {
    "informal": "Informal",
    "formal": "Formal",
}

LOSS_LABELS = {
    "stand": "Puesto o local",
    "merchandise": "Mercancía",
    "customers": "Clientela",
    "tools": "Herramientas",
    "displaced": "Me desplazaron de mi zona",
}

LOSS_RANGE_LABELS = {
    "lt_1m": "Menos de $1.000.000",
    "1m_5m": "Entre $1.000.000 y $5.000.000",
    "5m_20m": "Entre $5.000.000 y $20.000.000",
    "gt_20m": "Más de $20.000.000",
}

DOC_TYPE_LABELS = {
    "CC": "Cédula de ciudadanía",
    "CE": "Cédula de extranjería",
    "PPT": "Permiso por Protección Temporal",
    "PEP": "Permiso Especial de Permanencia",
}

ORIGIN_LABELS = {
    "form": "Formulario",
    "chat": "Chat",
    "field_agent": "Gestor en campo",
}

# Lo que ve la entidad en su lista de entregas (Vista 2.6 y 2.7).
DELIVERY_STATUS_ENTITY_LABELS = {
    "active": "Registrada",
    "confirmed": "Confirmada por el beneficiario",
    "disputed": "En disputa",
    "cancelled": "Cancelada",
}

LEGAL_BASIS_LABELS = {
    "public": "Entidad pública · Función legal",
    "A": "Ruta A · Encargada por convenio",
    "B": "Ruta B · Autorización del titular",
}

ZONE_LABELS = {
    "urban": "Urbana",
    "rural": "Rural",
}

BENEFICIARY_KIND_LABELS = {
    "natural_person": "Persona natural",
    "public_entity": "Entidad pública",
    "organization": "Organización",
}

ENTITY_KIND_LABELS = {
    "public": "Entidad pública",
    "foundation": "Fundación",
    "company": "Empresa",
    "control_body": "Ente de control",
    "platform": "Plataforma",
}

DUPLICATE_DECISION_LABELS = {
    "pending": "Sin resolver",
    "cancelled": "Cancelada (duplicado evitado)",
    "registered_justified": "Registrada con justificación",
}

TRANSFER_MEDIUM_LABELS = {
    "bank": "Banco",
    "digital_wallet": "Billetera digital",
    "money_order": "Giro",
}


def label(catalog: dict[str, str], code: str | None) -> str:
    """Etiqueta del código; si no existe, el código tal cual (nunca falla)."""
    return catalog.get(code or "", code or "")
