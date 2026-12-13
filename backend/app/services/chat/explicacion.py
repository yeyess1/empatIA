"""Explicabilidad por turno: traduce la traza técnica del grafo a una frase para la persona.

Cada respuesta del chat lleva «¿Por qué respondí esto?»: qué entendió el agente, quién lo decidió
(la IA, las reglas de palabras clave o el control de seguridad), con qué confianza y qué hizo con eso.
No agrega datos nuevos: solo lee la traza que el grafo ya produce.
"""

from __future__ import annotations

import ast
import re

FUNCIONES = {
    "consultar": "saber si te llegó un apoyo",
    "registrarme": "registrar tu negocio",
    "pedir": "pedir un apoyo",
    "reportar": "reportar una irregularidad",
    "programas": "conocer los programas de apoyo disponibles",
    "tablero": "ver cómo se usan los recursos",
    "persona": "hablar con una persona",
    "informacion": "información general sobre EmpatIA",
}
INTENCIONES = {
    "responde_paso": "Entendí que estabas respondiendo a mi pregunta",
    "pregunta": "Entendí que me estabas haciendo una pregunta",
}
CONFIANZA = {"alta": "confianza alta", "media": "confianza media", "baja": "confianza baja"}
CAMPOS = {
    "trade": "oficio", "modality": "modalidad", "city": "ciudad", "comuna": "comuna",
    "losses": "pérdidas", "kind": "tipo de irregularidad", "neighborhood": "barrio",
    "approx_date": "fecha aproximada", "entity": "entidad",
}
FUENTE_TEXTO = {"ia": "la IA (Gemini)", "reglas": "las reglas de palabras clave"}

_INTENCION = re.compile(r"intención=(\w+), confianza=(\w+)(?:, función=(\w+))?")


def _campos(evento: str) -> str:
    """«extraer_negocio → {...}» → «oficio: comidas, ciudad: Pereira…»."""
    try:
        datos = ast.literal_eval(evento.split("→", 1)[1].strip())
    except (IndexError, ValueError, SyntaxError):
        return ""
    partes = []
    for k, v in datos.items():
        if k not in CAMPOS or v in (None, "", []):
            continue
        valor = ", ".join(map(str, v)) if isinstance(v, list) else str(v)
        partes.append(f"{CAMPOS[k]}: {valor}")
    return "; ".join(partes)


def explicar(traza: list[str]) -> dict | None:
    """{texto, fuente} para mostrar bajo la respuesta, o None si el turno fue un botón sin decisión."""
    if not traza:
        return None
    if any(e.startswith("guardia:") or "amenaza" in e for e in traza):
        return {"fuente": "seguridad",
                "texto": "Detecté palabras de peligro o amenaza. Por tu seguridad dejé de hacer preguntas "
                         "y te muestro líneas de ayuda."}

    frases: list[str] = []
    fuente = "sistema"
    for e in traza:
        m = _INTENCION.search(e)
        if m and e.startswith("modelo:"):
            fuente = "ia"
            intencion, conf, funcion = m.groups()
            if conf == "baja" and intencion != "responde_paso":
                base = "No tuve del todo claro qué necesitas"
            elif intencion == "cambia_tema" and funcion:
                base = f"Entendí que quieres {FUNCIONES.get(funcion, funcion)}"
            else:
                base = INTENCIONES.get(intencion, "Interpreté tu mensaje")
            frases.append(f"{base} (lo decidió la IA con {CONFIANZA.get(conf, conf)}).")
            if conf == "baja":
                frases.append("Como no estaba seguro, te muestro opciones para que elijas.")
            elif conf == "media":
                frases.append("Te pregunto para confirmar antes de seguir.")
        elif "extraer_negocio" in e or "estructurar_reporte" in e:
            origen = "ia" if e.startswith("modelo") else "reglas"
            if fuente == "sistema":
                fuente = origen
            datos = _campos(e)
            if datos:
                frases.append(f"De lo que escribiste, {FUENTE_TEXTO[origen]} anotó: {datos}.")
        elif e.startswith("programas:"):
            frases.append("La respuesta usa los programas abiertos que están registrados en EmpatIA.")
        elif "sin respuesta" in e:
            fuente = "reglas"
            frases.append("La IA no respondió a tiempo, así que usé las reglas de palabras clave.")
        elif e.startswith("campo directo") or e.startswith("campos directos") or "hecho por el frontend" in e:
            frases.append("Ese dato lo escribiste en un campo protegido: no pasó por la IA.")
    if not frases:
        return None
    return {"fuente": fuente, "texto": " ".join(frases)}
