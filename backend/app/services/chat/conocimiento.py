"""Lo único que el modelo «sabe» para responder preguntas: programas abiertos hoy (de la BD) y hechos fijos.

- Los programas salen de `open_programs` (misma consulta que la Vista 1.3): solo lectura.
- Se guardan en memoria del proceso unos minutos. Es caché de lectura, no estado de conversación.
- Si la base no responde, el bloque dice que no hay datos de programas: el modelo no inventa.
- No lleva datos personales: solo nombres de programas, entidades, montos, cupos y vigencias.
"""

from __future__ import annotations

import logging
import threading
import time

from app.services.chat import catalogo as cat

log = logging.getLogger(__name__)

_TTL_S = 300.0
_cache: dict = {"t": 0.0, "programas": None, "sin_datos": False}  # sin_datos: la BD no respondió
_lock = threading.Lock()  # protege _cache
_carga = threading.Lock()  # una sola consulta a la vez; quien llega después espera esa misma


def _pesos(n: int | None) -> str | None:
    return None if n is None else "$ " + f"{n:,}".replace(",", ".")


def _fecha(d) -> str | None:
    return d.strftime("%d/%m/%Y") if d else None


def _cargar() -> list[dict]:
    from app.db.session import SessionLocal
    from app.services.requests import open_programs

    with SessionLocal() as db:
        ofertas = open_programs(db)
    return [{
        "nombre": o.name,
        "entidad": o.entity.name,
        "tipos": [t.label for t in o.support_types],
        "codigos": [t.value for t in o.support_types],
        "explicaciones": [f"{t.label}: {t.description}" for t in o.support_types if t.description],
        "comunas": [c.name for c in o.comunas] if o.comunas is not None else None,
        "monto": _pesos(o.amount_per_person_cop),
        "cupos": o.slots,
        "disponibles": o.slots_remaining,
        "ciudades": [m.name for m in o.municipalities],
        "cobertura": o.coverage_label,
        "hasta": _fecha(o.valid_to),
    } for o in ofertas]


def _refrescar() -> None:
    with _carga:
        if not _vencido():  # otro hilo ya la cargó mientras esperábamos
            return
        try:
            programas = _cargar()
        except Exception as exc:  # noqa: BLE001 — sin BD el chat sigue, sin programas
            log.warning("chat: no se pudieron leer los programas (%s)", type(exc).__name__)
            programas = None
        with _lock:
            if programas is not None or _cache["programas"] is None:
                _cache.update(t=time.monotonic(), programas=programas or [], sin_datos=programas is None)


def _vencido() -> bool:
    return _cache["programas"] is None or time.monotonic() - _cache["t"] > _TTL_S


def precalentar() -> None:
    """Carga los programas en segundo plano (al abrir el chat), para que el primer texto no espere la BD."""
    if _vencido() and not _carga.locked():
        threading.Thread(target=_refrescar, daemon=True).start()


def programas() -> list[dict]:
    """Programas abiertos hoy. Si la caché venció devuelve la anterior y refresca en segundo plano."""
    if _cache["programas"] is None:
        _refrescar()  # si ya hay una carga en curso (precalentar), espera esa
    elif _vencido():
        precalentar()
    return _cache["programas"] or []


def _de_ciudad(p: dict, ciudad: str | None) -> bool:
    return not ciudad or any(cat.norm(ciudad) in cat.norm(c) for c in p["ciudades"])


def _cubre_comuna(p: dict, comuna: str | None) -> bool | None:
    """True/False si se sabe; None si no hay comuna o el programa cubre todo el municipio."""
    if not comuna or p.get("comunas") is None:
        return None
    return any(cat.norm(comuna) == cat.norm(c) for c in p["comunas"])


def linea_programa(p: dict, ciudad: str | None = None, comuna: str | None = None) -> str:
    donde = ", ".join(p["ciudades"]) + (", todo el municipio" if p.get("comunas") is None
                                        else ", solo comunas " + ", ".join(p["comunas"]))
    partes = [p["nombre"], f"lo entrega {p['entidad']}", f"dónde: {donde}",
              "apoyo: " + ("; ".join(p.get("explicaciones") or []) or ", ".join(p["tipos"]))]
    if p["monto"]:
        partes.append(f"monto: {p['monto']} por persona")
    if p["cupos"]:
        partes.append(f"cupos: {p['disponibles']} disponibles de {p['cupos']}" if p["disponibles"] is not None
                      else f"cupos: {p['cupos']}")
    if p["hasta"]:
        partes.append(f"abierto hasta el {p['hasta']}")
    if ciudad and _de_ciudad(p, ciudad):
        cubre = _cubre_comuna(p, comuna)
        partes.append("[aplica en tu ciudad" + ("" if cubre is None else
                                                  f"; {'SÍ' if cubre else 'NO'} cubre la comuna {comuna}") + "]")
    return "- " + " · ".join(partes) + "."


def programas_de(ciudad: str | None) -> list[dict]:
    return [p for p in programas() if _de_ciudad(p, ciudad)]


HECHOS = """\
- Para quién: vendedores y comerciantes, formales e informales (ambulantes, estacionarios o semiestacionarios), \
afectados por el sismo del 10 de agosto de 2026 en Pereira, Manizales y Cali.
- Para pedir un apoyo hay que estar registrado en EmpatIA: la persona y su negocio (oficio, modalidad, ciudad, comuna \
y qué perdió). Se hace una sola vez y toma unos minutos; este chat ayuda a hacerlo. Registrarse no obliga a pedir nada.
- La solicitud pide: el negocio registrado, qué perdió (puesto, mercancía, ventas, herramientas), qué apoyo necesita, \
un relato corto opcional, el celular para avisos y la autorización de datos. Las fotos o documentos no son obligatorios.
- Cada programa cubre su ciudad y a veces solo algunas comunas. La entidad del programa revisa cada solicitud y decide; \
el sistema también revisa si ya recibió ese tipo de apoyo o si ya tiene una solicitud abierta del mismo tipo. Los \
requisitos específicos de cada programa los define la entidad al revisar la solicitud. El monto por persona de cada \
programa es fijo y ya está publicado: no lo decide la entidad caso a caso.
- EmpatIA no otorga ni paga apoyos: los dan las alcaldías, fundaciones y empresas de cada programa. EmpatIA conecta, \
registra y deja constancia con un folio. Nadie puede prometer que una solicitud se apruebe ni cuándo llega el dinero.
- Para saber si le llegó un apoyo: en la página de inicio, en «Consultar mis apoyos», escribe su número de cédula y la \
fecha de expedición del documento. No necesita registrarse para consultar.
- Si tiene un código de solicitud, en el inicio está «Tengo un código de solicitud» para ver cómo va.
- La solicitud también se puede llenar con el formulario («Ver formulario»), sobre lo mismo que se anotó en el chat.
- La solicitud y el reporte los envía la persona con el botón Enviar o Confirmar. El chat nunca envía nada solo.
- Datos protegidos (Ley 1581 de 2012): la cédula, la fecha de expedición y el celular se escriben en campos aparte que \
van directo al sistema; el asistente no los ve. Lo que se publica son cifras por comuna, sin nombres.
- Reportar una irregularidad (cobros por inscribirse, intermediarios que se quedan con parte, apoyos registrados que no \
llegaron, apoyos condicionados a votar, entregas a personas no afectadas): el reporte es anónimo por defecto, no se \
guarda el nombre, la IP ni datos del celular. Lo revisa un ente de control (Contraloría o Procuraduría), no la entidad \
señalada. El reporte recibe un código para consultar cómo avanza. No se puede prometer un resultado.
- Si un apoyo aparece como entregado pero no le llegó, «No lo recibí» avisa a la entidad, que tiene 5 días hábiles \
para responder.
- Cómo se usan los recursos: en el inicio, «Ver cómo se usan los recursos» abre el tablero público.
- Personas sordas: pueden hablar gratis con un intérprete de lengua de señas colombiana en el Centro de Relevo \
(centroderelevo.gov.co), del MinTIC. En este chat no hay una persona conectada.
- Emergencias: Policía 123. Denuncias: Fiscalía 122.
- Tipos de apoyo: transferencia (dinero para gastos urgentes), capital de trabajo (para volver a surtir el negocio), \
reparación o reposición del puesto, arriendo, crédito, kit humanitario (mercado y aseo), alivio tributario."""


def bloque(ciudad: str | None, comuna: str | None = None) -> str:
    """Texto de conocimiento para el modelo, agrupado por ciudad (la de la persona primero, si se conoce)."""
    todos = programas()
    if not todos:
        progs = "No hay datos de programas abiertos hoy."
    else:
        ciudades = list(dict.fromkeys(c for p in todos for c in p["ciudades"]))
        if ciudad:
            ciudades.sort(key=lambda c: not _de_ciudad({"ciudades": [c]}, ciudad))
            if not any(_de_ciudad({"ciudades": [c]}, ciudad) for c in ciudades):
                ciudades.insert(0, ciudad)
        partes = []
        for c in ciudades:
            propia = bool(ciudad) and _de_ciudad({"ciudades": [c]}, ciudad)
            lista = [p for p in todos if c in p["ciudades"]]
            cab = f"PROGRAMAS ABIERTOS HOY EN {c.upper()}" + (
                " (ciudad de la persona" + (f", comuna {comuna}" if comuna else "") + ")" if propia else "")
            filas = "\n".join(linea_programa(p, ciudad if propia else None, comuna) for p in lista) or "- Ninguno."
            partes.append(f"{cab}:\n{filas}")
        progs = "\n\n".join(partes) + "\nUn programa solo aplica en la ciudad bajo la que aparece."
    return f"{progs}\n\nHechos de EmpatIA:\n{HECHOS}"


def resumen_programas(ciudad: str | None, maximo: int = 4) -> str:
    """Respuesta fija (sin modelo) a «¿qué programas hay?»."""
    lista = programas_de(ciudad)
    donde = f" en {ciudad}" if ciudad else ""
    if not lista:
        return f"Hoy no tengo programas abiertos registrados{donde}."
    items = "; ".join(f"{p['nombre']}" + (f", {p['monto']} por persona" if p["monto"] else "") for p in lista[:maximo])
    mas = f" y {len(lista) - maximo} más" if len(lista) > maximo else ""
    return f"Hoy hay {len(lista)} programas abiertos{donde}: {items}{mas}."


def _precalentar_al_importar() -> None:
    from app.core.config import settings

    if settings.chat_llm_on:
        precalentar()


_precalentar_al_importar()


def tipos_disponibles(ciudad: str | None, comuna: str | None = None) -> set[str] | None:
    """Códigos de API con programa abierto en la ciudad (y que cubre la comuna, si se sabe). None = sin ciudad."""
    if not ciudad:
        return None
    programas_ciudad = programas_de(ciudad)
    if _cache["sin_datos"]:  # sin BD no sabemos qué hay abierto: se ofrecen todos (el envío lo valida la API)
        return None
    return {code for p in programas_ciudad if _cubre_comuna(p, comuna) is not False for code in p.get("codigos", [])}
