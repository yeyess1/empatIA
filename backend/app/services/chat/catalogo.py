"""Catálogos y reglas de palabras clave del chat asistido.

El chat habla el vocabulario del frontend (`frontend/src/lib/catalogs.ts` y `types/index.ts`):
los valores que devuelve son los mismos que usan el formulario y el repositorio de datos, que los
traduce a la API al registrar, solicitar o reportar. Si cambia un catálogo allá, se cambia aquí.

Las reglas de palabras clave son el respaldo del modelo: si no hay clave, el modelo falla o tarda,
el chat sigue funcionando con estas reglas y con botones.
"""

from __future__ import annotations

import re
import unicodedata

TRADES = {"jugos": "Jugos", "frutas": "Frutas", "comidas": "Comidas", "minutos": "Minutos", "ropa": "Ropa", "otro": "Otro"}
MODALITIES = {
    "ambulante": ("Ambulante", "Me muevo con el carrito o la mercancía"),
    "estacionario": ("Estacionario", "Siempre en el mismo lugar"),
    "semiestacionario": ("Semiestacionario", "Monto y desmonto en el mismo sitio"),
}
CITIES = ["Pereira", "Manizales", "Cali"]
COMUNAS: dict[str, list[str]] = {
    "Pereira": [
        "Centro", "Boston", "Consotá", "Cuba", "Del Café", "El Jardín", "El Oso", "El Poblado", "El Rocío",
        "Ferrocarril", "Olímpica", "Oriente", "Perla del Otún", "Río Otún", "San Joaquín", "San Nicolás",
        "Universidad", "Villa Santana", "Villavicencio",
    ],
    "Manizales": [
        "Atardeceres", "Ciudadela del Norte", "Cumanday", "Ecoturístico Cerro de Oro", "La Estación",
        "La Fuente", "La Macarena", "Palogrande", "San José", "Tesorito", "Universitaria",
    ],
    "Cali": [f"Comuna {i}" for i in range(1, 23)],
}
LOSSES = {
    "puesto": "Puesto o local", "mercancia": "Mercancía", "ventas": "Ventas", "herramientas": "Herramientas",
    "clientela": "Clientela", "desplazado": "Me sacaron de mi zona",
}
REQUEST_LOSSES = ["puesto", "mercancia", "ventas", "herramientas"]
LOSS_RANGES = {
    "menos_1m": "Menos de $ 1.000.000", "1m_3m": "Entre $ 1.000.000 y $ 3.000.000",
    "3m_10m": "Entre $ 3.000.000 y $ 10.000.000", "mas_10m": "Más de $ 10.000.000",
}
SUPPORTS = {
    "transferencia": ("Transferencia", "Dinero para gastos urgentes"),
    "capital_trabajo": ("Capital de trabajo", "Para volver a surtir tu negocio"),
    "reposicion_puesto": ("Reposición de puesto", "Para reparar o cambiar tu puesto"),
    "auxilio_arriendo": ("Auxilio de arriendo", "Para pagar el arriendo de tu local"),
    "mercado": ("Kit humanitario", "Mercado y elementos básicos"),
}
# Código del chat/frontend → código de la API (program.support_types).
SUPPORT_TO_API = {"transferencia": "transfer", "capital_trabajo": "working_capital", "reposicion_puesto": "repair",
                  "auxilio_arriendo": "rent", "mercado": "humanitarian_kit"}
REPORT_KINDS = {
    "no_recibido": "Apoyo registrado que no recibí",
    "recibio_menos": "Recibí menos de lo registrado",
    "cobro": "Me cobraron por inscribirme o recibir",
    "intermediario": "Un intermediario se quedó con una parte",
    "no_afectados": "Le dieron a personas no afectadas",
    "politico": "Me lo condicionaron a votar o apoyar a alguien",
    "discriminacion": "Me trataron distinto o no me dejaron inscribir",
    "otro": "Otra cosa",
}
APPROX_DATES = {"semana": "Esta semana", "mes": "Este mes", "antes": "Hace más de un mes", "no_recuerdo": "No recuerdo"}

LINEAS_EMERGENCIA = [
    {"nombre": "Policía (emergencias)", "numero": "123"},
    {"nombre": "Fiscalía (denuncias)", "numero": "122"},
]


def norm(text: str | None) -> str:
    """Minúsculas sin tildes, para comparar palabras."""
    nfkd = unicodedata.normalize("NFD", (text or "").lower())
    return "".join(c for c in nfkd if unicodedata.category(c) != "Mn")


def _has(n: str, pattern: str) -> bool:
    return re.search(pattern, n) is not None


# --- Guardias --------------------------------------------------------------------------------

_AMENAZA = (r"amenaz|\bmatar|me matan|matarme|me mata\b|hacerme dano|me van a hacer|me siguen|me persigu|"
            r"lastimar|\bgolpe|\barma\b|\barmas\b|miedo de denunciar|tengo miedo")
_ENVIAR = r"\b(enviala|envialo|mandala|mandalo|enviala ya|envia(r)? (la|mi) solicitud|enviar ya)\b"


# Temas que no tienen nada que ver con EmpatIA (modo reglas). Lista corta y explícita: ante la duda, se sigue el paso.
_FUERA_DE_TEMA = (r"\bchistes?\b|\bbromas?\b|adivinanza|\bpoemas?\b|\bcancion|\bcantame|\bcuentos?\b|"
                  r"\bclima\b|\bfutbol|\bpartido de|\bnovela|\bpelicula|\breceta|\bhoroscopo|\bloteria|"
                  r"\btareas? de|\bmatematica|\bquien eres|\bque eres\b|\beres (un )?robot|\bchatgpt|"
                  r"\bte quiero\b|\bnovia\b|\bnovio\b|\bjuguemos|\bjugar a")


def es_fuera_de_tema(text: str) -> bool:
    return _has(norm(text), _FUERA_DE_TEMA)


def es_amenaza(text: str) -> bool:
    return _has(norm(text), _AMENAZA)


def pide_enviar(text: str) -> bool:
    return _has(norm(text), _ENVIAR)


# --- Reglas de extracción (respaldo del modelo) ----------------------------------------------


def tipo_irregularidad(text: str) -> str | None:
    n = norm(text)
    if _has(n, r"no me (llego|dieron)|nunca me llego|no lo recibi|nunca recibi|no recibi"):
        return "no_recibido"
    if _has(n, r"me dieron menos|solo me dieron|incomplet|menos de lo"):
        return "recibio_menos"
    if _has(n, r"pidio (plata|dinero|\d)|me cobr|cobran|cobro|mil para|pagar para|pagarle para|me pidieron (plata|dinero|\d)"):
        return "cobro"
    if _has(n, r"intermediari|lider|se quedo con|la mitad|una parte"):
        return "intermediario"
    if _has(n, r"no afectad|ni vende|gente que no|no son vendedor"):
        return "no_afectados"
    if _has(n, r"\bvot|politic|concejal|candidat"):
        return "politico"
    if _has(n, r"venezolan|discrimin|por ser |no me dejaron inscribir"):
        return "discriminacion"
    return None


def ciudad_de(text: str) -> str | None:
    n = norm(text)
    for city in CITIES:
        if re.search(rf"\b{norm(city)}\b", n):
            return city
    return None


def comuna_de(text: str, city: str | None) -> tuple[str | None, str | None]:
    """(comuna, ciudad). Si la ciudad no se dijo, se deduce de una comuna con nombre único."""
    n = norm(text)
    candidates = [(c, city) for c in COMUNAS[city]] if city else [(c, k) for k, v in COMUNAS.items() for c in v]
    # Primero los nombres largos, para que «El Poblado» gane a «Centro» si aparecen ambos.
    for comuna, comuna_city in sorted(candidates, key=lambda x: -len(x[0])):
        if re.search(rf"\b{re.escape(norm(comuna))}\b", n):
            return comuna, comuna_city
    return None, city


def negocio_por_reglas(text: str) -> dict:
    n = norm(text)
    out: dict = {}
    if _has(n, r"jugo|salpicon|limonada"):
        out["trade"] = "jugos"
    elif _has(n, r"fruta"):
        out["trade"] = "frutas"
    elif _has(n, r"comida|empanada|arepa|frito|almuerzo|chuzo|tinto|\bcafe\b|perro|hamburguesa"):
        out["trade"] = "comidas"
    elif _has(n, r"minuto|recarga"):
        out["trade"] = "minutos"
    elif _has(n, r"ropa|zapato|media|gorra|camiseta"):
        out["trade"] = "ropa"
    if _has(n, r"no se mueve|no me muevo"):
        out["modality"], out["modality_confidence"] = "estacionario", 0.85
    elif _has(n, r"carrito|carreta|triciclo|bicicleta|ambulante|caminando|recorro|me muevo|se mueve|muevo|por la calle|vendo en los buses"):
        out["modality"], out["modality_confidence"] = "ambulante", 0.9
    elif _has(n, r"kiosco|caseta|\blocal\b|siempre en el mismo|mismo lugar|fijo|no se mueve"):
        out["modality"], out["modality_confidence"] = "estacionario", 0.85
    elif _has(n, r"toldo|carpa|\bmesa\b|armo|desarmo|monto y desmonto"):
        out["modality"], out["modality_confidence"] = "semiestacionario", 0.8
    city = ciudad_de(text)
    comuna, city = comuna_de(text, city)
    if city:
        out["city"] = city
    if comuna:
        out["comuna"] = comuna
    return out


def perdidas_por_reglas(text: str) -> list[str]:
    n = norm(text)
    out = []
    if _has(n, r"carrito|puesto|toldo|carreta|kiosco|\blocal\b|caseta"):
        out.append("puesto")
    if _has(n, r"mercancia|fruta|producto|surtido|mercado|ropa"):
        out.append("mercancia")
    if _has(n, r"venta|no vendo|no he vendido|no pude vender"):
        out.append("ventas")
    if _has(n, r"herramienta|licuadora|nevera|estufa|olla|exprimidor"):
        out.append("herramientas")
    if _has(n, r"cliente"):
        out.append("clientela")
    if _has(n, r"me sacaron|desaloj|reubic"):
        out.append("desplazado")
    return out


def fecha_por_reglas(text: str) -> str | None:
    n = norm(text)
    if _has(n, r"\bhoy\b|\bayer\b|esta semana|antier"):
        return "semana"
    if _has(n, r"este mes|hace unos dias|semana pasada|hace (una|dos|1|2) semanas?"):
        return "mes"
    if _has(n, r"mes pasado|hace (\w+ )?meses|el ano pasado|en (octubre|noviembre|septiembre)"):
        return "antes"
    return None


def reporte_por_reglas(text: str) -> dict:
    out: dict = {}
    kind = tipo_irregularidad(text)
    if kind:
        out["kind"] = kind
    city = ciudad_de(text)
    comuna, city = comuna_de(text, city)
    if city:
        out["city"] = city
    if comuna:
        out["neighborhood"] = comuna
    fecha = fecha_por_reglas(text)
    if fecha:
        out["approx_date"] = fecha
    return out


def opcion_por_texto(text: str, options: list[dict]) -> str | None:
    """Busca el botón que la persona escribió con sus palabras («se mueve» → ambulante)."""
    n = norm(text).strip()
    if not n:
        return None
    for o in options:  # primero coincidencia exacta («Comuna 10» no es «Comuna 1»)
        if n in (norm(o["etiqueta"]), norm(str(o["valor"]))):
            return o["valor"]
    for o in sorted(options, key=lambda o: -len(o["etiqueta"])):
        label = norm(o["etiqueta"])
        help_ = norm(o.get("ayuda", ""))
        if re.search(rf"(?<!\w){re.escape(label)}(?!\w)", n) or (len(n) > 3 and (n in label or n in help_)):
            return o["valor"]
    return None
