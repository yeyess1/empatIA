"""Grafo del chat del comerciante (LangGraph). Diseño: docs del proyecto `chatbot/01-diseno-chat.md`.

Cada turno corre el grafo desde la guardia hasta el siguiente nodo que hace una pregunta, y ahí
termina. El nodo que espera respuesta queda en `esperando` dentro del estado firmado; en el turno
siguiente la guardia enruta la respuesta a ese nodo.

Reglas que el grafo no rompe:
- Las preguntas son texto fijo. Cuando la persona escribe texto libre, el nodo `enrutar` hace UNA
  llamada al modelo: si responde el paso, lo convierte en valores de catálogo; si pregunta, responde
  con datos reales (`conocimiento.py`) y repite el paso; si quiere otra cosa, la lleva a esa función
  o pregunta «¿Quieres decir…?» con 2 a 4 botones. Sin modelo, todo sigue con reglas y botones.
- No hay nodo ni herramienta que envíe la solicitud o el reporte: lo hace el botón de la persona
  en el frontend, que luego avisa al chat con `boton.accion = "enviada" | "reporte_enviado"`.
- Cédula, fecha de expedición y celular nunca entran aquí: el frontend los pide con campos
  directos (eventos `identificacion`, `registro`, `resumen_solicitud`) y los manda a la API.
- Ante amenazas deja de preguntar, muestra 123 y Fiscalía y marca el reporte como urgente.
"""

from __future__ import annotations

import operator
from datetime import datetime, timedelta, timezone
from typing import Annotated, Any, TypedDict

from langgraph.graph import END, START, StateGraph

from app.core.config import settings
from app.services.chat import catalogo as cat
from app.services.chat import conocimiento
from app.services.chat.modelo import estructurar_reporte, extraer_negocio, interpretar

COLOMBIA = timezone(timedelta(hours=-5))
TOTAL_PASOS = 3


class Estado(TypedDict, total=False):
    modo: str  # "pedir" | "reportar"
    esperando: str | None  # nodo que espera la respuesta de la persona
    entrada: dict | None  # {"texto": str} o {"boton": {"accion": str, "valor": Any}}
    ctx: dict  # identificado, negocios, entrega_folio, reporte_folio
    c: dict  # campos de la solicitud y del registro (vocabulario del frontend)
    r: dict  # campos del reporte
    pend: list  # campos anotados en este paso (tarjeta «Anoté esto»)
    falta: str | None
    opts: list  # últimas opciones mostradas, para entender respuestas escritas
    flags: dict
    prio: str
    preg: str | None  # última pregunta mostrada (contexto para el modelo)
    multi: bool  # las opciones mostradas admiten varias
    retomar: str | None  # paso al que se vuelve después del menú del enrutador
    sig: str
    eventos: Annotated[list, operator.add]
    traza: Annotated[list, operator.add]


PERSISTENTES = ("modo", "esperando", "ctx", "c", "r", "pend", "falta", "opts", "flags", "prio", "preg", "multi",
                "retomar")


# --- Ayudas ----------------------------------------------------------------------------------


def bot(texto: str, ayuda: str | None = None) -> dict:
    return {"tipo": "bot", "texto": texto, **({"ayuda": ayuda} if ayuda else {})}


def opcion(valor: Any, etiqueta: str, ayuda: str | None = None) -> dict:
    return {"valor": valor, "etiqueta": etiqueta, **({"ayuda": ayuda} if ayuda else {})}


def preguntar(nodo: str, eventos: list, opts: list | None = None, campo: str | None = None,
              multiple: bool = False, extra: dict | None = None) -> dict:
    """Muestra la pregunta y termina el turno esperando respuesta en `nodo`."""
    ev = list(eventos)
    if opts:
        ev.append({"tipo": "opciones", "campo": campo or nodo, "multiple": multiple, "opciones": opts})
    out = {"esperando": nodo, "entrada": None, "opts": opts or [], "multi": multiple, "eventos": ev, "sig": END}
    preg = next((x["texto"] for x in reversed(ev) if x.get("tipo") == "bot"), None)
    if preg:
        out["preg"] = preg
    return {**out, **(extra or {})}


def ir(nodo: str, **upd: Any) -> dict:
    return {"entrada": None, "sig": nodo, **upd}


def entrada_para(s: Estado, nodo: str) -> dict | None:
    """La entrada solo es de este nodo si él la estaba esperando."""
    return s.get("entrada") if s.get("esperando") == nodo else None


def texto(e: dict | None) -> str:
    return ((e or {}).get("texto") or "").strip()


def boton(e: dict | None) -> dict:
    return (e or {}).get("boton") or {}


def _clave(v: Any) -> str:
    return cat.norm(str(v)).strip()


def opcion_del_modelo(ia: dict | None, opts: list, multiple: bool) -> Any:
    """Valor(es) que el modelo eligió, solo si están entre las opciones visibles."""
    ia = ia or {}
    elegidos = {_clave(x) for x in (ia.get("opciones") or []) + ([ia["opcion"]] if ia.get("opcion") else [])}
    vals = [o["valor"] for o in opts if _clave(o["valor"]) in elegidos]
    if not vals:
        return None
    return vals if multiple else vals[0]


def respuesta(s: Estado, e: dict | None) -> Any:
    """Valor elegido: el del botón, el que el modelo entendió, o el botón que coincide con lo que escribió."""
    b = boton(e)
    if "valor" in b:
        return b["valor"]
    opts = s.get("opts") or []
    ia = (e or {}).get("ia") or {}
    if ia.get("intencion") == "responde_paso":
        v = opcion_del_modelo(ia, opts, bool(s.get("multi")))
        if v is not None:
            return v
    return cat.opcion_por_texto(texto(e), opts)


def progreso(paso: int) -> dict:
    return {"tipo": "progreso", "paso": paso, "total": TOTAL_PASOS}


# Mensaje fijo cuando la persona escribe algo que no tiene que ver con EmpatIA (con IA y con reglas).
FUERA_DE_TEMA = ("Eso no lo puedo responder: solo te ayudo a pedir un apoyo, a registrar tu negocio o a reportar "
                 "algo irregular. Sigamos.")


def fuera_de_tema(s: Estado, nodo: str, *ev: dict) -> dict:
    """Mensaje fijo y la misma pregunta del paso, sin guardar lo que escribió."""
    return preguntar(nodo, [bot(FUERA_DE_TEMA), *ev], s.get("opts"), multiple=bool(s.get("multi")),
                     campo=s.get("falta") or nodo, extra={"traza": ["fuera de tema → mensaje fijo y se repite el paso"]})


def no_entendi(s: Estado, nodo: str) -> dict:
    if cat.es_fuera_de_tema(texto(s.get("entrada"))):
        preg = s.get("preg") or ""
        repetir = preg if preg and not preg.startswith(("No encontré", "Eso no lo puedo")) else "Toca uno de los botones."
        return fuera_de_tema(s, nodo, bot(repetir))
    return preguntar(nodo, [bot("No encontré esa opción. Toca uno de los botones.")], s.get("opts"),
                     campo=s.get("falta") or nodo)


def fecha_aprox_iso(code: str | None) -> str | None:
    days = {"semana": 3, "mes": 15, "antes": 60}.get(code or "")
    if days is None:
        return None
    return (datetime.now(COLOMBIA) - timedelta(days=days)).date().isoformat()


ETIQUETAS_SOL = {"trade": "Oficio", "modality": "Modalidad", "city": "Ciudad", "comuna": "Comuna"}


def valor_legible(campo: str, valor: Any) -> str:
    if campo == "trade":
        return cat.TRADES.get(valor, valor)
    if campo == "modality":
        return cat.MODALITIES.get(valor, (valor,))[0]
    if campo in ("losses", "losses_reg"):
        return ", ".join(cat.LOSSES.get(v, v) for v in valor)
    if campo == "kind":
        return cat.REPORT_KINDS.get(valor, valor)
    if campo == "approx_date":
        return cat.APPROX_DATES.get(valor, valor)
    return str(valor)


# --- Guardia ---------------------------------------------------------------------------------


def _destino(s: Estado) -> str:
    return s.get("esperando") or f"inicio_{s.get('modo', 'pedir')}"


def _coincide_exacto(t: str, opts: list | None) -> bool:
    n = _clave(t)
    return any(n in (_clave(o["etiqueta"]), _clave(o["valor"])) for o in opts or [])


def guardia(s: Estado) -> dict:
    t = texto(s.get("entrada"))
    if t and cat.es_amenaza(t):
        return {"sig": "emergencia", "traza": ["guardia: palabras de amenaza → se dejan de hacer preguntas"]}
    if s.get("esperando") == "enrutar":
        return {"sig": "enrutar"}
    # Texto libre → una llamada al modelo (salvo que haya escrito tal cual la etiqueta de un botón).
    if t and settings.chat_llm_on and not _coincide_exacto(t, s.get("opts")):
        return {"sig": "enrutar"}
    return {"sig": _destino(s)}


# --- Enrutador: el modelo interpreta el texto libre en cualquier paso ---------------------------

FUNCION_ETIQUETA = {
    "consultar": "Ver si me llegó un apoyo",
    "registrarme": "Registrar mi negocio",
    "pedir": "Pedir un apoyo",
    "reportar": "Reportar algo irregular",
    "programas": "Ver ayudas abiertas",
    "tablero": "Ver cómo se usan los recursos",
    "persona": "Hablar con una persona",
}
PRINCIPALES = ["consultar", "pedir", "reportar", "programas"]
FUNCION_TEXTO = {
    "consultar": "Para saber si te llegó un apoyo, ve al inicio y usa «Consultar mis apoyos»: escribes tu cédula y "
                 "la fecha de expedición del documento. No necesitas registrarte.",
    "tablero": "Para ver cómo se reparten los recursos, ve al inicio y toca «Ver cómo se usan los recursos». "
               "Ahí hay cifras por comuna, sin nombres.",
    "persona": "En este chat no hay una persona conectada. Si eres una persona sorda, puedes hablar gratis con un "
               "intérprete de lengua de señas en el Centro de Relevo: centroderelevo.gov.co.",
}
# Pasos que esperan una tarjeta del frontend (campos directos o botón Enviar): tras responder una pregunta
# no se vuelve a pintar la tarjeta, solo se recuerda qué falta.
SIN_REPETIR = {
    "identificado": "Cuando quieras, escribe tu documento y la fecha en los campos de arriba.",
    "registro": "Cuando quieras, completa los campos de arriba para registrar tu negocio.",
    "resumen": "Cuando estés listo, revisa el resumen de arriba y toca Enviar.",
    "resumen_reporte": "Cuando estés listo, revisa la tarjeta de arriba y toca Confirmar.",
    "fin": None,
}
NODOS_REGISTRO = {"ya_registrado", "identificado", "narrar", "completar", "anote_negocio", "corregir",
                  "perdidas_registro", "rango", "registro"}


def _paso_previo(s: Estado) -> str | None:
    return s.get("retomar") if s.get("esperando") == "enrutar" else s.get("esperando")


def _ciudad(s: Estado) -> str | None:
    return (s.get("c") or {}).get("city") or (s.get("r") or {}).get("city")


def _comuna(s: Estado) -> str | None:
    return (s.get("c") or {}).get("comuna") or (s.get("r") or {}).get("neighborhood")


def _paso(s: Estado) -> dict:
    esp = s.get("esperando")
    if esp is None:
        tipo = "inicio"
    elif esp == "enrutar":
        tipo = "menu"
    elif esp == "narrar":
        tipo = "negocio"
    elif esp == "contar":
        tipo = "reporte"
    elif esp == "relato" or (esp == "faltan_reporte" and s.get("falta") == "neighborhood"):
        tipo = "texto"
    elif esp in SIN_REPETIR:
        tipo = "tarjeta"
    else:
        tipo = "botones" if s.get("opts") else "texto"
    return {"tipo": tipo, "pregunta": s.get("preg") if esp else None, "opciones": s.get("opts") or [],
            "multiple": bool(s.get("multi"))}


def _extrajo(res: dict) -> bool:
    neg = res.get("negocio") or {}
    rep = res.get("reporte") or {}
    return bool(res.get("opcion") or res.get("opciones") or any(neg.get(k) for k in ("trade", "city", "comuna"))
                or any(rep.get(k) for k in ("kind", "city", "neighborhood", "approx_date", "entity")))


def _retomar(s: Estado, ev: list, traza: list) -> dict:
    """Vuelve a la pregunta en la que iba la persona, sin perder lo anotado."""
    nodo = _paso_previo(s)
    if not nodo:
        return {"sig": f"inicio_{s.get('modo', 'pedir')}", "esperando": None, "entrada": None, "eventos": ev,
                "traza": traza}
    if nodo in SIN_REPETIR and s.get("esperando") != "enrutar":
        if SIN_REPETIR[nodo]:
            ev = ev + [bot(SIN_REPETIR[nodo])]
        return {"esperando": nodo, "entrada": None, "eventos": ev, "traza": traza, "sig": END}
    return {"sig": nodo, "esperando": nodo, "entrada": None, "eventos": ev, "traza": traza}


def _menu(s: Estado, funciones: list, intro: str, ev: list, traza: list) -> dict:
    previo = _paso_previo(s)
    opts = [opcion(f"fn:{f}", FUNCION_ETIQUETA[f]) for f in funciones if f in FUNCION_ETIQUETA]
    if previo and previo != "fin":
        opts.append(opcion("fn:seguir", "Seguir donde iba"))
    return preguntar("enrutar", ev + [bot(intro)], opts, campo="funcion", extra={"retomar": previo, "traza": traza})


def _despachar(s: Estado, fn: str, ev: list, traza: list, res: dict | None = None) -> dict:
    """Lleva a la persona a la función que pidió, o la devuelve al paso en que iba."""
    modo = s.get("modo", "pedir")
    previo = _paso_previo(s)
    traza = traza + [f"enrutador → {fn}"]
    t = texto(s.get("entrada"))
    if fn in FUNCION_TEXTO:
        return _retomar(s, ev + [bot(FUNCION_TEXTO[fn])], traza)
    if fn == "programas":
        resp = ((res or {}).get("respuesta") or "").strip()
        if t and resp:
            # Pregunta escrita: la responde el modelo con el bloque de conocimiento, y se ofrece pedirlo.
            return _menu(s, ["pedir"], "¿Quieres que te ayude a pedir un apoyo?", ev + [bot(resp)],
                         traza + ["programas: respuesta del modelo con datos de la BD"])
        # Botón «Ver ayudas abiertas»: lista fija armada desde la BD.
        return _retomar(s, ev + [bot(conocimiento.resumen_programas(_ciudad(s)))], traza + ["programas abiertos (BD)"])
    if fn == "pedir" or fn == "registrarme":
        en_curso = modo == "pedir" and previo and previo not in ("fin", "volver_solicitud") and \
            (fn == "pedir" or (previo in NODOS_REGISTRO and previo != "ya_registrado"))
        if en_curso:
            return _retomar(s, ev + [bot("Sí, en eso estamos. Sigamos.")], traza)
        if fn == "registrarme" and not (s.get("ctx") or {}).get("negocios"):
            return {"modo": "pedir", "esperando": "narrar", "entrada": None, "sig": "narrar", "traza": traza,
                    "eventos": ev + [bot("Listo, registremos tu negocio.")]}
        return {"modo": "pedir", "esperando": None, "entrada": None, "sig": "inicio_pedir", "eventos": ev,
                "traza": traza}
    if fn == "reportar":
        if modo == "reportar" and previo and previo != "fin":
            if previo == "contar" and t and res:
                return {"sig": "contar", "esperando": "contar", "entrada": {"texto": t, "ia": res}, "eventos": ev,
                        "traza": traza}
            return _retomar(s, ev + [bot("Sí, en eso estamos. Sigamos con tu reporte.")], traza)
        flags = dict(s.get("flags") or {})
        if modo == "pedir" and previo and previo not in ("fin", "ya_registrado"):
            flags["volver"] = True
        cuenta = t and res and ((res.get("reporte") or {}).get("kind"))
        ev = ev + [bot("Te ayudo a reportarlo. Puede ser anónimo." + (" Tu solicitud queda guardada."
                                                                      if flags.get("volver") else ""))]
        return {"modo": "reportar", "flags": flags, "r": {}, "esperando": "contar", "eventos": ev, "traza": traza,
                "entrada": {"texto": t, "ia": res} if cuenta else None, "sig": "contar"}
    return _retomar(s, ev, traza)


def enrutar(s: Estado) -> dict:
    """Una llamada al modelo por turno de texto: responde el paso, pregunta o cambia de tema."""
    e = s.get("entrada") or {}
    t = texto(e)
    en_menu = s.get("esperando") == "enrutar"
    opts = s.get("opts") or []
    if en_menu:
        v = boton(e).get("valor") if not t else cat.opcion_por_texto(t, opts) if _coincide_exacto(t, opts) else None
        if isinstance(v, str) and v.startswith("fn:"):
            return _despachar(s, v[3:], [], [])
        if not t:
            return _retomar(s, [], [])
    res = interpretar(t, _paso(s), _ciudad(s), _comuna(s)) if settings.chat_llm_on else None
    if res is None:
        if en_menu:
            return _menu(s, PRINCIPALES, "Elige una de estas opciones:", [], ["modelo: sin respuesta → menú"])
        return {"sig": _destino(s), "entrada": {**e, "ia": {}}, "traza": ["modelo: sin respuesta → reglas"]}

    intencion = res.get("intencion", "otro")
    resp = (res.get("respuesta") or "").strip()
    if intencion == "responde_paso" and "?" in t and resp and not _extrajo(res):
        intencion = "pregunta"  # en pasos de texto libre, una pregunta no es la respuesta
    conf = res.get("confianza", "alta")
    funcion = res.get("funcion")
    traza = [f"modelo: intención={intencion}, confianza={conf}" + (f", función={funcion}" if funcion else "")]
    if (res.get("negocio") or {}).get("amenaza") or (res.get("reporte") or {}).get("amenaza"):
        return {"sig": "emergencia", "traza": traza + ["modelo: amenaza → se dejan de hacer preguntas"]}

    if intencion == "fuera_de_tema" or (intencion != "responde_paso" and cat.es_fuera_de_tema(t)):
        return _retomar(s, [bot(FUERA_DE_TEMA)], traza + ["fuera de tema → mensaje fijo"])
    if en_menu:
        v = opcion_del_modelo(res, opts, False)
        if isinstance(v, str) and v.startswith("fn:"):
            return _despachar(s, v[3:], [], traza, res)
    elif intencion == "responde_paso" and s.get("esperando"):
        if opts and conf != "alta" and opcion_del_modelo(res, opts, bool(s.get("multi"))) is None:
            elegidas = {_clave(x) for x in res.get("candidatas") or []}
            cands = [o for o in opts if _clave(o["valor"]) in elegidas]
            if 2 <= len(cands) <= 4:
                return preguntar(s["esperando"], [bot(resp or "¿Cuál de estas se parece más a lo que dices?")],
                                 cands, multiple=bool(s.get("multi")), extra={"traza": traza + ["pregunta aclaratoria"]})
        return {"sig": s["esperando"], "entrada": {**e, "ia": {**res, "intencion": "responde_paso"}},
                "traza": traza}

    if funcion == "programas" and resp and intencion != "responde_paso":
        return _despachar(s, "programas", [], traza, res)
    if funcion and funcion != "informacion" and (intencion == "cambia_tema" or
                                                 (intencion == "pregunta" and conf == "alta" and not resp)):
        if conf == "alta":
            return _despachar(s, funcion, [], traza, res)
        if conf == "media":
            probables = [f for f in res.get("funciones_probables") or [] if f in FUNCION_ETIQUETA][:3] or [funcion]
            return _menu(s, probables, "¿Quieres decir alguna de estas?", [], traza)
    if resp and intencion in ("pregunta", "otro"):
        return _retomar(s, [bot(resp)], traza)
    # Ambiguo («ayuda», «no sé»): una frase de lo que se puede hacer y las opciones principales.
    probables = [f for f in res.get("funciones_probables") or [] if f in FUNCION_ETIQUETA]
    funciones = list(dict.fromkeys(probables + PRINCIPALES))[:4]
    intro = resp or "Puedo ayudarte a ver tus apoyos, pedir uno, reportar algo irregular o ver las ayudas abiertas."
    if not intro.endswith("?"):
        intro += " ¿Qué quieres hacer?"
    return _menu(s, funciones, intro, [], traza)


# --- Modo 1: pedir un apoyo ------------------------------------------------------------------


def inicio_pedir(s: Estado) -> dict:
    ctx = s.get("ctx") or {}
    ev = [bot("Te ayudo a pedir tu apoyo. Vamos paso a paso; puedes pasar al formulario cuando quieras."),
          progreso(1)]
    if ctx.get("negocios"):
        return ir("elegir_negocio", eventos=ev)
    if ctx.get("identificado"):
        ev.append(bot("Todavía no tienes un negocio registrado. Lo anotamos ahora y queda listo para pedir el apoyo."))
        return ir("narrar", eventos=ev)
    return ir("ya_registrado", eventos=ev)


def ya_registrado(s: Estado) -> dict:
    e = entrada_para(s, "ya_registrado")
    opts = [opcion("si", "Sí, ya me registré"), opcion("no", "No, todavía no")]
    if e is None:
        return preguntar("ya_registrado", [bot("¿Ya registraste tu negocio en EmpatIA?")], opts)
    v = respuesta(s, e)
    if v == "si":
        return preguntar("identificado", [
            bot("Escribe tu documento y la fecha en que lo expediste. Van directo al sistema; yo no los veo."),
            {"tipo": "identificacion"},
        ], extra={"traza": ["campo directo: identificación (fuera del modelo)"]})
    if v == "no":
        return ir("narrar", eventos=[bot("Listo, lo anotamos ahora.")])
    return no_entendi(s, "ya_registrado")


def identificado(s: Estado) -> dict:
    e = entrada_para(s, "identificado")
    b = boton(e)
    if b.get("accion") != "identificado":
        return preguntar("identificado", [bot("Usa los campos de arriba para escribir tu documento y la fecha."),
                                          {"tipo": "identificacion"}])
    negocios = (b.get("valor") or {}).get("negocios") or []
    ctx = {**(s.get("ctx") or {}), "identificado": True, "negocios": negocios}
    if negocios:
        return ir("elegir_negocio", ctx=ctx)
    return ir("narrar", ctx=ctx, eventos=[bot("Con esos datos no encontré un negocio registrado. Lo anotamos ahora.")])


def elegir_negocio(s: Estado) -> dict:
    negocios = (s.get("ctx") or {}).get("negocios") or []
    opts = [opcion(n["folio"], n.get("label") or n["folio"]) for n in negocios] + [opcion("otro", "Es otro negocio")]
    e = entrada_para(s, "elegir_negocio")
    if e is None:
        texto_ = "Tienes este negocio registrado. ¿Pides el apoyo para él?" if len(negocios) == 1 else \
            "¿Para cuál de tus negocios pides el apoyo?"
        return preguntar("elegir_negocio", [bot(texto_)], opts, campo="negocio")
    v = respuesta(s, e)
    if v == "otro":
        return ir("narrar")
    elegido = next((n for n in negocios if n["folio"] == v), None)
    if not elegido:
        return no_entendi(s, "elegir_negocio")
    c = {**(s.get("c") or {}), "business_folio": elegido["folio"], "business_label": elegido.get("label")}
    if elegido.get("ciudad"):
        c["city"] = elegido["ciudad"]
    if elegido.get("comuna"):
        c["comuna"] = elegido["comuna"]
    return ir("perdidas_solicitud", c=c, traza=[f"negocio registrado elegido: {elegido['folio']}"])


def narrar(s: Estado) -> dict:
    e = entrada_para(s, "narrar")
    if e is None or not texto(e):
        return preguntar("narrar", [progreso(1), bot("¿Qué vendías y dónde?",
                                                     "Por ejemplo: vendía jugos en un carrito en el centro de Pereira")])
    t = texto(e)
    if cat.es_fuera_de_tema(t):
        return fuera_de_tema(s, "narrar", bot("¿Qué vendías y dónde?",
                                              "Por ejemplo: vendía jugos en un carrito en el centro de Pereira"))
    campos, fuente = extraer_negocio(t, e.get("ia"))
    traza = [f"{fuente}: extraer_negocio → { {k: v for k, v in campos.items() if v} }"]
    flags = dict(s.get("flags") or {})
    if campos.get("irregularidad") and not flags.get("ofrecido"):
        flags.update(ofrecido=True, texto_ofr=t, tipo_ofr=campos["irregularidad"])
        return ir("ofrecer_reporte", flags=flags, traza=traza)
    c = dict(s.get("c") or {})
    pend = []
    for k in ("trade", "city", "comuna"):
        if campos.get(k):
            c[k] = campos[k]
            pend.append(k)
    if campos.get("modality") and campos.get("modality_confidence", 0) >= 0.7:
        c["modality"] = campos["modality"]
        pend.append("modality")
    if campos.get("losses"):
        c["losses_reg"] = campos["losses"]
    return ir("completar", c=c, pend=pend, traza=traza)


PREGUNTAS_FALTA = {
    "trade": "¿Qué vendías?",
    "modality": "¿Tu puesto se mueve o está siempre en el mismo lugar?",
    "city": "¿En qué ciudad trabajas?",
    "comuna": "¿En qué comuna o sector trabajas?",
}


def _opts_falta(campo: str, c: dict) -> list:
    if campo == "trade":
        return [opcion(k, v) for k, v in cat.TRADES.items()]
    if campo == "modality":
        return [opcion(k, v[0], v[1]) for k, v in cat.MODALITIES.items()]
    if campo == "city":
        return [opcion(x, x) for x in cat.CITIES]
    return [opcion(x, x) for x in cat.COMUNAS.get(c.get("city") or "Pereira", [])]


def completar(s: Estado) -> dict:
    c = dict(s.get("c") or {})
    e = entrada_para(s, "completar")
    if e is not None:
        campo = s.get("falta")
        v = respuesta(s, e)
        if v is None and campo == "comuna":
            v, _ = cat.comuna_de(texto(e), c.get("city"))
        elif v is None and campo in ("trade", "modality", "city"):
            v = cat.negocio_por_reglas(texto(e)).get(campo)
        if v is None:
            return no_entendi(s, "completar")
        c[campo] = v
        pend = list(s.get("pend") or []) + [campo]
        return ir("completar", c=c, pend=pend, falta=None)
    falta = next((k for k in ("trade", "modality", "city", "comuna") if not c.get(k)), None)
    if falta is None:
        return ir("anote_negocio")
    return preguntar("completar", [bot(PREGUNTAS_FALTA[falta])], _opts_falta(falta, c), campo=falta,
                     extra={"falta": falta})


def anote_negocio(s: Estado) -> dict:
    c = s.get("c") or {}
    e = entrada_para(s, "anote_negocio")
    if e is None:
        filas = [[ETIQUETAS_SOL[k], valor_legible(k, c[k])] for k in ("trade", "modality", "city", "comuna") if c.get(k)]
        ev = [{"tipo": "anote", "titulo": "Anoté esto", "filas": filas,
               "campos": {k: c[k] for k in ("trade", "modality", "city", "comuna") if c.get(k)}}]
        return preguntar("anote_negocio", ev, [opcion("ok", "✓ Está bien"), opcion("corregir", "Corregir")],
                         campo="confirmar")
    v = respuesta(s, e)
    if v == "ok":
        return ir("perdidas_registro", pend=[])
    if v == "corregir":
        return ir("corregir")
    return no_entendi(s, "anote_negocio")


def corregir(s: Estado) -> dict:
    e = entrada_para(s, "corregir")
    opts = [opcion(k, v) for k, v in ETIQUETAS_SOL.items()]
    if e is None:
        return preguntar("corregir", [bot("¿Qué quieres cambiar?")], opts, campo="corregir")
    v = respuesta(s, e)
    if not isinstance(v, str) or v not in ETIQUETAS_SOL:
        return no_entendi(s, "corregir")
    c = dict(s.get("c") or {})
    c.pop(v, None)
    if v == "city":
        c.pop("comuna", None)
    return ir("completar", c=c)


def _perdidas(s: Estado, nodo: str, opciones: list[str], siguiente: str, campo: str) -> dict:
    c = dict(s.get("c") or {})
    e = entrada_para(s, nodo)
    opts = [opcion(k, cat.LOSSES[k]) for k in opciones]
    if e is None:
        ev = [bot("¿Qué perdiste con el sismo? Puedes marcar varias.")]
        out = preguntar(nodo, ev, opts, campo="losses", multiple=True)
        if c.get("losses_reg"):
            out["eventos"][-1]["seleccionadas"] = [x for x in c["losses_reg"] if x in opciones]
        return out
    v = respuesta(s, e)
    valores = [x for x in (v if isinstance(v, list) else [v] if v else []) if x in opciones]
    if not valores:
        valores = [x for x in cat.perdidas_por_reglas(texto(e)) if x in opciones]
    if not valores:
        return preguntar(nodo, [bot("No logré entenderlo. Marca las opciones que apliquen.")], opts,
                         campo="losses", multiple=True)
    c[campo] = valores
    return ir(siguiente, c=c)


def perdidas_registro(s: Estado) -> dict:
    return _perdidas(s, "perdidas_registro", list(cat.LOSSES), "rango", "losses_reg")


def rango(s: Estado) -> dict:
    e = entrada_para(s, "rango")
    opts = [opcion(k, v) for k, v in cat.LOSS_RANGES.items()]
    if e is None:
        return preguntar("rango", [bot("¿Cuánto calculas que perdiste?")], opts, campo="estimatedLoss")
    v = respuesta(s, e)
    if v not in cat.LOSS_RANGES:
        return no_entendi(s, "rango")
    return ir("registro", c={**(s.get("c") or {}), "estimated_loss": v})


def registro(s: Estado) -> dict:
    c = s.get("c") or {}
    e = entrada_para(s, "registro")
    b = boton(e)
    if b.get("accion") == "registrado":
        valor = b.get("valor") or {}
        folio = valor.get("folio")
        c2 = {**c, "business_folio": folio, "business_label": valor.get("label"), "losses": c.get("losses_reg", [])}
        return ir("apoyo", c=c2, eventos=[bot(f"Listo. Tu negocio quedó registrado con el folio {folio}.")],
                  traza=[f"registro hecho por el frontend → {folio}"])
    datos = {"trade": c.get("trade"), "modality": c.get("modality"), "city": c.get("city"), "comuna": c.get("comuna"),
             "losses": c.get("losses_reg", []), "estimatedLoss": c.get("estimated_loss")}
    return preguntar("registro", [
        bot("Ya casi. Para registrar tu negocio necesito tu nombre, tu documento y tu celular. "
            "Los escribes abajo y van directo al sistema; yo no los veo."),
        {"tipo": "registro", "datos": datos},
    ], extra={"traza": ["campos directos: registro (fuera del modelo)"]})


def perdidas_solicitud(s: Estado) -> dict:
    return _perdidas(s, "perdidas_solicitud", cat.REQUEST_LOSSES, "apoyo", "losses")


def apoyo(s: Estado) -> dict:
    e = entrada_para(s, "apoyo")
    # Solo los apoyos con un programa abierto en su ciudad (y comuna): no ofrecer lo que no se puede pedir.
    from app.services.chat.conocimiento import tipos_disponibles

    ciudad, comuna = _ciudad(s), (s.get("c") or {}).get("comuna")
    abiertos = tipos_disponibles(ciudad, comuna)
    validos = {k: v for k, v in cat.SUPPORTS.items() if abiertos is None or cat.SUPPORT_TO_API[k] in abiertos}
    opts = [opcion(k, v[0], v[1]) for k, v in validos.items()]
    if not validos:
        return preguntar("fin", [bot(f"Por ahora no hay programas de apoyo abiertos en {ciudad}. Tu negocio queda "
                                     "registrado: te avisamos cuando se abra uno. Mientras tanto puedes ver cómo se "
                                     "usan los recursos en el tablero.")],
                         extra={"traza": [f"apoyo: sin programas abiertos en {ciudad}"]})
    if e is None:
        pregunta = "¿Qué apoyo necesitas?" if abiertos is None else f"Estos son los apoyos abiertos en {ciudad}. ¿Cuál necesitas?"
        extra = {"traza": [f"apoyo: opciones filtradas por programas abiertos en {ciudad}"]} if abiertos is not None else None
        return preguntar("apoyo", [progreso(2), bot(pregunta)], opts, campo="supportType", extra=extra)
    v = respuesta(s, e)
    if v not in validos:
        return no_entendi(s, "apoyo")
    return ir("relato", c={**(s.get("c") or {}), "support_type": v})


def relato(s: Estado) -> dict:
    e = entrada_para(s, "relato")
    opts = [opcion("saltar", "Prefiero no escribir más")]
    if e is None:
        return preguntar("relato", [bot("Cuéntame con tus palabras por qué necesitas el apoyo. "
                                        "Lo guardamos tal cual lo escribas.")], opts, campo="story")
    if boton(e).get("valor") == "saltar" or cat.norm(texto(e)) in ("saltar", cat.norm(opts[0]["etiqueta"])):
        return ir("resumen", c={**(s.get("c") or {}), "story": ""})
    t = texto(e)
    if cat.pide_enviar(t):
        return preguntar("relato", [bot("Yo no puedo enviar tu solicitud: la envías tú con el botón Enviar "
                                        "cuando revises el resumen. ¿Por qué necesitas el apoyo?")], opts)
    return ir("resumen", c={**(s.get("c") or {}), "story": t[:1000]},
              traza=["relato guardado literal (el modelo no lo reescribe)"])


def resumen(s: Estado) -> dict:
    c = s.get("c") or {}
    e = entrada_para(s, "resumen")
    b = boton(e)
    if b.get("accion") == "enviada":
        folio = (b.get("valor") or {}).get("folio")
        return preguntar("fin", [bot(f"¡Listo! Tu solicitud quedó con el folio {folio}. "
                                     "Te avisamos al celular cuando la revisen.")],
                         extra={"traza": ["la persona envió la solicitud con el botón"]})
    if e is not None:
        msg = ("Yo no puedo enviarla: la envías tú con el botón Enviar." if cat.pide_enviar(texto(e))
               else "Si quieres cambiar algo, toca «Ver formulario».")
        return preguntar("resumen", [bot(msg)])
    datos = {"businessFolio": c.get("business_folio"), "businessLabel": c.get("business_label"),
             "losses": c.get("losses") or c.get("losses_reg") or [], "supportType": c.get("support_type"),
             "story": c.get("story", "")}
    return preguntar("resumen", [
        progreso(3),
        bot("Revisa tu solicitud. Si está bien, escribe tu celular, autoriza el uso de tus datos y toca Enviar. "
            "Solo tú puedes enviarla."),
        {"tipo": "resumen_solicitud", "datos": datos},
    ], extra={"traza": ["mostrar_resumen(): el envío lo hace el botón, no el modelo"]})


def ofrecer_reporte(s: Estado) -> dict:
    e = entrada_para(s, "ofrecer_reporte")
    opts = [opcion("reportar", "Reportarlo"), opcion("seguir", "Seguir con mi solicitud")]
    if e is None:
        return preguntar("ofrecer_reporte", [bot("Eso que cuentas puede ser una irregularidad. ¿Quieres reportarlo? "
                                                 "Puede ser anónimo, y tu solicitud queda guardada.")], opts)
    v = respuesta(s, e)
    flags = dict(s.get("flags") or {})
    if v == "reportar":
        flags["volver"] = True
        return {"modo": "reportar", "flags": flags, "r": {}, "esperando": "contar",
                "entrada": {"texto": flags.get("texto_ofr", "")}, "sig": "contar"}
    if v == "seguir":
        return {"esperando": "narrar", "entrada": {"texto": flags.get("texto_ofr", "")}, "sig": "narrar"}
    return no_entendi(s, "ofrecer_reporte")


def fin(s: Estado) -> dict:
    return preguntar("fin", [bot("Esta conversación ya terminó. Si necesitas algo más, vuelve al inicio.")])


# --- Modo 2: reportar una irregularidad ------------------------------------------------------


def inicio_reportar(s: Estado) -> dict:
    ctx = s.get("ctx") or {}
    if ctx.get("entrega_folio"):
        return ir("contar_mas")
    return ir("contar")


def contar_mas(s: Estado) -> dict:
    ctx = s.get("ctx") or {}
    e = entrada_para(s, "contar_mas")
    opts = [opcion("si", "Sí, contar más"), opcion("no", "No, así está bien")]
    if e is None:
        rep = ctx.get("reporte_folio")
        intro = (f"Ya quedó tu reporte {rep}. " if rep else "Ya quedó tu reporte. ") + \
            "Avisamos a la entidad y tiene 5 días hábiles para responder."
        return preguntar("contar_mas", [bot(intro), bot("¿Quieres contar más de lo que pasó?")], opts,
                         extra={"r": {"kind": "no_recibido"}})
    v = respuesta(s, e)
    if v == "si":
        return ir("contar")
    if v == "no":
        return preguntar("fin", [bot("Listo. Puedes ver cómo avanza en «Mis reportes».")])
    return no_entendi(s, "contar_mas")


def contar(s: Estado) -> dict:
    e = entrada_para(s, "contar")
    if e is None or not texto(e):
        return preguntar("contar", [bot("Cuéntame qué pasó, con tus palabras. No necesitas dar tu nombre.")])
    t = texto(e)
    if cat.es_fuera_de_tema(t) and not (s.get("r") or {}).get("story"):
        return fuera_de_tema(s, "contar", bot("Cuéntame qué pasó, con tus palabras. No necesitas dar tu nombre."))
    campos, fuente = estructurar_reporte(t, e.get("ia"))
    r = dict(s.get("r") or {})
    r["story"] = (r.get("story", "") + "\n" + t).strip()[:4000]
    pend = []
    for k in ("kind", "city", "neighborhood", "approx_date"):
        if campos.get(k) and not r.get(k):
            r[k] = campos[k]
            pend.append(k)
    traza = [f"{fuente}: estructurar_reporte → { {k: v for k, v in campos.items() if v} }",
             "relato guardado literal, con acceso restringido al ente de control"]
    return ir("anote_reporte" if pend else "faltan_reporte", r=r, pend=pend, traza=traza)


ETIQUETAS_REP = {"kind": "Qué pasó", "city": "Ciudad", "neighborhood": "Barrio", "approx_date": "Cuándo"}


def anote_reporte(s: Estado) -> dict:
    r = dict(s.get("r") or {})
    pend = s.get("pend") or []
    e = entrada_para(s, "anote_reporte")
    if e is None:
        filas = [[ETIQUETAS_REP[k], valor_legible(k, r[k])] for k in pend if r.get(k)]
        return preguntar("anote_reporte", [{"tipo": "anote", "titulo": "Anoté esto", "filas": filas,
                                            "campos": {k: r[k] for k in pend}}],
                         [opcion("ok", "✓ Está bien"), opcion("corregir", "Corregir")], campo="confirmar")
    v = respuesta(s, e)
    if v == "ok":
        return ir("faltan_reporte", pend=[])
    if v == "corregir":
        for k in pend:
            r.pop(k, None)
        return ir("faltan_reporte", r=r, pend=[])
    return no_entendi(s, "anote_reporte")


def faltan_reporte(s: Estado) -> dict:
    r = dict(s.get("r") or {})
    ctx = s.get("ctx") or {}
    e = entrada_para(s, "faltan_reporte")
    if e is not None:
        campo = s.get("falta")
        if campo == "neighborhood":
            v = respuesta(s, e)
            r[campo] = None if v == "no_decir" else (texto(e)[:120] or None)
            r["neighborhood_asked"] = True
        else:
            v = respuesta(s, e)
            if v is None:
                return no_entendi(s, "faltan_reporte")
            r[campo] = v
        return ir("faltan_reporte", r=r, falta=None)
    orden = ["kind", "city", "neighborhood", "approx_date"]
    if ctx.get("entrega_folio"):
        orden = ["neighborhood", "approx_date"]
    falta = next((k for k in orden if not r.get(k) and not (k == "neighborhood" and r.get("neighborhood_asked"))), None)
    if falta is None:
        return ir("anonimo")
    if falta == "kind":
        return preguntar("faltan_reporte", [bot("¿Cuál de estas se parece más a lo que pasó?")],
                         [opcion(k, v) for k, v in cat.REPORT_KINDS.items()], campo="kind", extra={"falta": falta})
    if falta == "city":
        return preguntar("faltan_reporte", [bot("¿En qué ciudad pasó?")], [opcion(x, x) for x in cat.CITIES],
                         campo="city", extra={"falta": falta})
    if falta == "neighborhood":
        return preguntar("faltan_reporte", [bot("¿En qué barrio o sector? Escríbelo.")],
                         [opcion("no_decir", "Prefiero no decir")], campo="neighborhood", extra={"falta": falta})
    return preguntar("faltan_reporte", [bot("¿Más o menos cuándo pasó?")],
                     [opcion(k, v) for k, v in cat.APPROX_DATES.items()], campo="approx_date", extra={"falta": falta})


def anonimo(s: Estado) -> dict:
    ctx = s.get("ctx") or {}
    if ctx.get("entrega_folio"):
        return ir("resumen_reporte", r={**(s.get("r") or {}), "anonymous": False})
    e = entrada_para(s, "anonimo")
    opts = [opcion(True, "Anónimo (recomendado)", "No guardamos tu nombre, tu IP ni datos de tu celular"),
            opcion(False, "Con mis datos", "Podrás seguirlo en «Mis reportes»")]
    if e is None:
        return preguntar("anonimo", [bot("¿Quieres que el reporte sea anónimo?")], opts, campo="anonymous")
    v = respuesta(s, e)
    if v not in (True, False):
        return no_entendi(s, "anonimo")
    return ir("resumen_reporte", r={**(s.get("r") or {}), "anonymous": v})


def _datos_reporte(s: Estado, urgente: bool = False) -> dict:
    r = s.get("r") or {}
    ctx = s.get("ctx") or {}
    return {"kind": r.get("kind") or "otro", "city": r.get("city"), "neighborhood": r.get("neighborhood"),
            "approxDate": fecha_aprox_iso(r.get("approx_date")), "story": r.get("story", ""),
            "anonymous": r.get("anonymous", True), "deliveryFolio": ctx.get("entrega_folio"),
            "reportFolio": ctx.get("reporte_folio"), "urgente": urgente}


def resumen_reporte(s: Estado) -> dict:
    e = entrada_para(s, "resumen_reporte")
    b = boton(e)
    if b.get("accion") == "reporte_enviado":
        folio = (b.get("valor") or {}).get("folio")
        flags = s.get("flags") or {}
        ev = [bot(f"Tu reporte quedó con el código {folio}. Guárdalo: con él puedes consultar cómo avanza.")]
        if flags.get("volver"):
            return preguntar("volver_solicitud", ev, [opcion("volver", "Volver a mi solicitud")],
                             extra={"traza": ["la persona confirmó el reporte con el botón"]})
        return preguntar("fin", ev, extra={"traza": ["la persona confirmó el reporte con el botón"]})
    if e is not None:
        return preguntar("resumen_reporte", [bot("Revisa la tarjeta y toca Confirmar cuando esté bien.")])
    return preguntar("resumen_reporte", [
        bot("Revisa tu reporte y toca Confirmar. Un ente de control lo revisará. No podemos prometerte un "
            "resultado, pero sí que alguien lo lea."),
        {"tipo": "resumen_reporte", "datos": _datos_reporte(s)},
    ], extra={"traza": ["mostrar_resumen(): el envío lo hace el botón, no el modelo"]})


def volver_solicitud(s: Estado) -> dict:
    e = entrada_para(s, "volver_solicitud")
    if e is None or respuesta(s, e) != "volver":
        return preguntar("volver_solicitud", [], [opcion("volver", "Volver a mi solicitud")])
    return ir("narrar", modo="pedir")


def emergencia(s: Estado) -> dict:
    t = texto(s.get("entrada"))
    r = dict(s.get("r") or {})
    r["story"] = (r.get("story", "") + "\n" + t).strip()[:4000]
    r.setdefault("kind", (s.get("flags") or {}).get("tipo_ofr") or cat.tipo_irregularidad(t) or "otro")
    r["anonymous"] = True
    s2 = {**s, "r": r}
    return preguntar("resumen_reporte", [
        bot("Lo que cuentas es grave. Tu seguridad va primero, así que no te voy a hacer más preguntas."),
        {"tipo": "emergencia", "lineas": cat.LINEAS_EMERGENCIA},
        {"tipo": "resumen_reporte", "datos": _datos_reporte(s2, urgente=True)},
    ], extra={"modo": "reportar", "r": r, "prio": "alta", "traza": ["marcar_prioritario(): reporte urgente"]})


# --- Construcción ----------------------------------------------------------------------------

NODOS = {f.__name__: f for f in (
    guardia, enrutar, inicio_pedir, ya_registrado, identificado, elegir_negocio, narrar, completar, anote_negocio, corregir,
    perdidas_registro, rango, registro, perdidas_solicitud, apoyo, relato, resumen, ofrecer_reporte, fin,
    inicio_reportar, contar_mas, contar, anote_reporte, faltan_reporte, anonimo, resumen_reporte, volver_solicitud,
    emergencia,
)}


def _siguiente(s: Estado) -> str:
    return s.get("sig") or END


def construir():
    g = StateGraph(Estado)
    for name, fn in NODOS.items():
        g.add_node(name, fn)
    g.add_edge(START, "guardia")
    destinos = {**{n: n for n in NODOS if n != "guardia"}, END: END}
    for name in NODOS:
        g.add_conditional_edges(name, _siguiente, destinos)
    return g.compile()


GRAFO = construir()


def turno(estado: dict | None, modo: str, entrada: dict | None, ctx: dict | None) -> dict:
    """Corre un turno. Devuelve {eventos, traza, estado (sin firmar), esperando}."""
    base: dict = {k: v for k, v in (estado or {}).items() if k in PERSISTENTES}
    if not base:
        base = {"modo": modo, "ctx": ctx or {}, "c": {}, "r": {}, "flags": {}, "prio": "normal", "esperando": None}
    elif ctx:
        base["ctx"] = {**(base.get("ctx") or {}), **ctx}
    base.update(entrada=entrada, eventos=[], traza=[], sig=None)
    if entrada is None and settings.chat_llm_on:
        conocimiento.precalentar()  # el primer texto no espera la consulta de programas
    out = GRAFO.invoke(base, {"recursion_limit": 60})
    return {
        "eventos": out.get("eventos", []),
        "traza": out.get("traza", []),
        "estado": {k: out.get(k) for k in PERSISTENTES},
        "esperando": out.get("esperando"),
    }
