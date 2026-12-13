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
_cache: dict = {"t": 0.0, "programas": None}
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
                _cache.update(t=time.monotonic(), programas=programas or [])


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


def linea_programa(p: dict) -> str:
    partes = [f"{p['nombre']} ({p['entidad']})", "tipo: " + ", ".join(p["tipos"])]
    if p["monto"]:
        partes.append(f"{p['monto']} por persona")
    if p["cupos"]:
        partes.append(f"{p['cupos']} cupos" + (f", {p['disponibles']} disponibles" if p["disponibles"] is not None
                                                 else ""))
    partes.append(", ".join(p["ciudades"]) + f" ({p['cobertura'].lower()})")
    if p["hasta"]:
        partes.append(f"abierto hasta el {p['hasta']}")
    return "- " + "; ".join(partes) + "."


def programas_de(ciudad: str | None) -> list[dict]:
    return [p for p in programas() if _de_ciudad(p, ciudad)]


HECHOS = """\
- EmpatIA ayuda a comerciantes informales afectados por el sismo en Pereira, Manizales y Cali a consultar sus apoyos, \
registrar su negocio, pedir un apoyo y reportar irregularidades. También muestra cómo se reparten los recursos.
- EmpatIA no otorga ni paga apoyos. Los dan las alcaldías, fundaciones y empresas de cada programa; la entidad del \
programa revisa cada solicitud y decide. Nadie puede prometer que una solicitud se apruebe.
- Para saber si le llegó un apoyo: en la página de inicio, en «Consultar mis apoyos», escribe su número de cédula y la \
fecha de expedición del documento. No necesita registrarse para consultar.
- Si tiene un código de solicitud, en el inicio está «Tengo un código de solicitud» para ver cómo va.
- Para pedir un apoyo primero se registra el negocio, una sola vez. Este chat ayuda a registrarlo y a llenar la \
solicitud paso a paso; también se puede hacer con el formulario («Ver formulario»).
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


def bloque(ciudad: str | None) -> str:
    """Texto de conocimiento para el modelo, filtrado por ciudad si ya se conoce."""
    lista = programas_de(ciudad)
    donde = f" en {ciudad}" if ciudad else ""
    if lista:
        progs = f"Programas de apoyo abiertos hoy{donde}:\n" + "\n".join(linea_programa(p) for p in lista)
    else:
        progs = f"No hay datos de programas abiertos hoy{donde}."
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
