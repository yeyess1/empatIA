"""Chat del comerciante (POST /api/v1/chat). No usa base de datos ni el modelo: corre con reglas."""

import pytest
from fastapi.testclient import TestClient

from app.core.config import settings
from app.main import app
from app.services.chat import estado as firma
from app.services.chat import traza
from app.services.chat.privacidad import redactar

client = TestClient(app)


GUARDAR_REAL = traza.guardar


@pytest.fixture(autouse=True)
def sin_modelo(monkeypatch):
    monkeypatch.setattr(settings, "CHAT_LLM_ENABLED", False)
    monkeypatch.setattr(settings, "HMAC_SECRET", "test_hmac_secret")
    monkeypatch.setattr(traza, "guardar", lambda *a, **k: None)  # sin escribir en la BD real


def turnos(modo, pasos, contexto=None):
    estado, out = None, None
    for i, paso in enumerate(pasos):
        body = {"modo": modo, "estado": estado}
        if i == 0 and contexto:
            body["contexto"] = contexto
        if isinstance(paso, str):
            body["texto"] = paso
        elif paso is not None:
            body["boton"] = paso
        r = client.post("/api/v1/chat", json=body)
        assert r.status_code == 200, r.text
        out = r.json()
        estado = out["estado"]
    return out


def tipo(out, t):
    return next((e for e in out["eventos"] if e["tipo"] == t), None)


def test_jorge_cuenta_su_negocio_y_se_anotan_cuatro_campos():
    out = turnos("pedir", [None, {"valor": "no"}, "vendía jugos en un carrito en el centro de Pereira"])
    assert out["esperando"] == "anote_negocio"
    assert tipo(out, "anote")["campos"] == {"trade": "jugos", "modality": "ambulante", "city": "Pereira",
                                            "comuna": "Centro"}


def test_falta_modalidad_y_se_entiende_escrita():
    out = turnos("pedir", [None, {"valor": "no"}, "tengo un puesto de comidas en Cali"])
    assert tipo(out, "opciones")["campo"] == "modality"
    out = turnos("pedir", [None, {"valor": "no"}, "tengo un puesto de comidas en Cali", "se mueve"])
    assert tipo(out, "opciones")["campo"] == "comuna"


def test_flujo_completo_termina_en_resumen_sin_enviar():
    out = turnos("pedir", [
        None, {"valor": "no"}, "vendía jugos en un carrito en el centro de Pereira", {"valor": "ok"},
        {"valor": ["puesto", "mercancia"]}, {"valor": "1m_3m"},
    ])
    assert tipo(out, "registro")["datos"]["estimatedLoss"] == "1m_3m"
    out = turnos("pedir", [
        None, {"valor": "no"}, "vendía jugos en un carrito en el centro de Pereira", {"valor": "ok"},
        {"valor": ["puesto", "mercancia"]}, {"valor": "1m_3m"},
        {"accion": "registrado", "valor": {"folio": "REG-2026-000456", "label": "Jugos"}},
        {"valor": "capital_trabajo"}, "envíala ya",
    ])
    assert out["esperando"] == "relato"
    assert "no puedo enviar" in out["eventos"][0]["texto"]


def test_negocio_registrado_salta_al_paso_dos():
    ctx = {"identificado": True, "negocios": [{"folio": "REG-1", "label": "Jugos"}]}
    out = turnos("pedir", [None, {"valor": "REG-1"}, {"valor": ["puesto"]}, {"valor": "transferencia"},
                           {"valor": "saltar"}], contexto=ctx)
    datos = tipo(out, "resumen_solicitud")["datos"]
    assert datos == {"businessFolio": "REG-1", "businessLabel": "Jugos", "losses": ["puesto"],
                     "supportType": "transferencia", "story": ""}


def test_irregularidad_ofrece_reporte():
    out = turnos("pedir", [None, {"valor": "no"}, "el presidente de la junta me cobró 50 mil para la lista"])
    assert out["esperando"] == "ofrecer_reporte"
    out = turnos("pedir", [None, {"valor": "no"}, "el presidente de la junta me cobró 50 mil para la lista",
                           {"valor": "reportar"}])
    assert tipo(out, "anote")["campos"]["kind"] == "cobro"


def test_amenaza_corta_las_preguntas_y_muestra_lineas():
    out = turnos("pedir", [None, {"valor": "no"}, "me amenazaron si denuncio"])
    assert [x["numero"] for x in tipo(out, "emergencia")["lineas"]] == ["123", "122"]
    assert tipo(out, "resumen_reporte")["datos"]["urgente"] is True
    assert tipo(out, "opciones") is None


def test_no_lo_recibi_complementa_el_reporte():
    ctx = {"identificado": True, "entrega_folio": "ENT-1", "reporte_folio": "REP-2026-000045"}
    out = turnos("reportar", [None, {"valor": "si"}, "nunca me llegó el mercado en Cuba", {"valor": "ok"},
                              {"valor": "semana"}], contexto=ctx)
    datos = tipo(out, "resumen_reporte")["datos"]
    assert datos["reportFolio"] == "REP-2026-000045" and datos["anonymous"] is False
    assert datos["neighborhood"] == "Cuba" and datos["approxDate"]


def test_estado_alterado_se_rechaza():
    out = turnos("pedir", [None])
    cuerpo, firma_ = out["estado"].split(".")
    r = client.post("/api/v1/chat", json={"modo": "pedir", "estado": cuerpo + "x." + firma_, "texto": "hola"})
    assert r.status_code == 400
    assert firma.leer(out["estado"])["esperando"] == "ya_registrado"


def test_redactar_quita_documentos_y_correos():
    assert redactar("mi cédula es 1088000202 y mi correo a@b.co") == "mi cédula es [NÚMERO] y mi correo [CORREO]"


# --- Con el modelo simulado (sin llamar a Gemini ni a la BD) -----------------------------------

from app.services.chat import conocimiento, modelo  # noqa: E402

PROGRAMAS = [{"nombre": "Reactívate Pereira – Capital de trabajo", "entidad": "Alcaldía de Pereira",
              "tipos": ["Capital de trabajo"], "monto": "$ 1.000.000", "cupos": 1500, "disponibles": 1500,
              "ciudades": ["Pereira"], "cobertura": "Todo el municipio", "hasta": "31/03/2027"}]


@pytest.fixture
def con_modelo(monkeypatch):
    """Activa el modelo y reemplaza la llamada a Gemini por una respuesta fija."""
    monkeypatch.setattr(settings, "CHAT_LLM_ENABLED", True)
    monkeypatch.setattr(settings, "GEMINI_API_KEY", "clave-de-prueba")
    monkeypatch.setattr(conocimiento, "programas", lambda: PROGRAMAS)
    monkeypatch.setattr(conocimiento, "precalentar", lambda: None)
    llamadas = []

    def simular(**turno):
        def _generar(system, contents, schema, max_tokens=1000):
            llamadas.append({"system": system, "contents": contents})
            return None if turno.get("falla") else modelo.Turno(**turno)
        monkeypatch.setattr(modelo, "_generar", _generar)
        return llamadas

    return simular


def bots(out):
    return [e["texto"] for e in out["eventos"] if e["tipo"] == "bot"]


def test_pregunta_al_inicio_responde_y_repite_el_paso(con_modelo):
    llamadas = con_modelo(intencion="pregunta", funcion="informacion",
                          respuesta="EmpatIA te ayuda a pedir apoyos, pero no los paga.")
    out = turnos("pedir", [None, "¿y ustedes qué hacen?"])
    assert bots(out) == ["EmpatIA te ayuda a pedir apoyos, pero no los paga.", "¿Ya registraste tu negocio en EmpatIA?"]
    assert out["esperando"] == "ya_registrado" and tipo(out, "opciones")
    assert out["traza"][0].startswith("modelo: intención=pregunta")
    assert len(llamadas) == 1 and "Reactívate Pereira" in llamadas[0]["system"]  # anclado a programas reales


def test_respuesta_con_palabras_a_un_paso_de_botones_avanza(con_modelo):
    con_modelo(intencion="responde_paso", opcion="no")
    out = turnos("pedir", [None, "pues la verdad todavía no lo he hecho"])
    assert out["esperando"] == "narrar"


def test_que_ayudas_hay_responde_con_programas_de_la_bd(con_modelo):
    con_modelo(intencion="cambia_tema", funcion="programas", confianza="alta")
    out = turnos("pedir", [None, "¿de qué ayudas me hablas?"])
    assert "Reactívate Pereira" in bots(out)[0] and "$ 1.000.000" in bots(out)[0]
    assert out["esperando"] == "ya_registrado"


def test_texto_ambiguo_muestra_opciones_y_se_puede_volver(con_modelo):
    con_modelo(intencion="cambia_tema", confianza="baja", funciones_probables=["consultar", "pedir"])
    out = turnos("pedir", [None, "ayuda"])
    valores = [o["valor"] for o in tipo(out, "opciones")["opciones"]]
    assert out["esperando"] == "enrutar" and valores[:2] == ["fn:consultar", "fn:pedir"] and "fn:seguir" in valores
    out = turnos("pedir", [None, "ayuda", {"valor": "fn:seguir"}])
    assert out["esperando"] == "ya_registrado"


def test_cambiar_a_reportar_pasa_el_relato_sin_otra_llamada(con_modelo):
    llamadas = con_modelo(intencion="cambia_tema", funcion="reportar", confianza="alta", reporte={"kind": "cobro"})
    out = turnos("pedir", [None, "un man de la junta me pidió plata"])
    assert out["esperando"] == "anote_reporte" and tipo(out, "anote")["campos"] == {"kind": "cobro"}
    assert len(llamadas) == 1


def test_si_el_modelo_falla_siguen_las_reglas(con_modelo):
    con_modelo(falla=True)
    out = turnos("pedir", [None, "¿de qué ayudas me hablas?"])
    assert bots(out) == ["No encontré esa opción. Toca uno de los botones."]


def test_el_modelo_no_recibe_documentos(con_modelo):
    llamadas = con_modelo(intencion="otro", respuesta="Tus datos van en los campos de arriba.")
    turnos("pedir", [None, "mi cédula es 1088000202"])
    assert "1088000202" not in llamadas[0]["contents"] and "[NÚMERO]" in llamadas[0]["contents"]


def test_pregunta_sobre_programas_la_responde_el_modelo_y_ofrece_pedir(con_modelo):
    llamadas = con_modelo(intencion="pregunta", funcion="programas", confianza="alta",
                          respuesta="En Pereira, Reactívate Pereira da $ 1.000.000 por persona para surtir tu negocio.")
    out = turnos("pedir", [None, "¿cuánto me dan?"])
    assert bots(out) == ["En Pereira, Reactívate Pereira da $ 1.000.000 por persona para surtir tu negocio.",
                         "¿Quieres que te ayude a pedir un apoyo?"]
    assert [o["valor"] for o in tipo(out, "opciones")["opciones"]] == ["fn:pedir", "fn:seguir"]
    assert "cubre" in llamadas[0]["system"] or "todo el municipio" in llamadas[0]["system"]
    out = turnos("pedir", [None, "¿cuánto me dan?", {"valor": "fn:seguir"}])
    assert out["esperando"] == "ya_registrado"


# --- Traza persistida (chat_trace) y ficha del caso, en una transacción que se revierte ---------


def test_traza_por_turno_y_visible_en_la_ficha(monkeypatch):
    import uuid

    from sqlalchemy import select
    from sqlalchemy.orm import Session

    from app.api.deps import get_current_user, get_db
    from app.db import session as db_session
    from app.models import AppUser, ChatTrace, Program, Request
    from app.schemas.requests import RequestSubmit

    conn = db_session.engine.connect()
    trans = conn.begin()
    db = Session(bind=conn, autoflush=False, join_transaction_mode="create_savepoint")
    try:
        monkeypatch.setattr(traza, "guardar", GUARDAR_REAL)
        monkeypatch.setattr(db_session, "SessionLocal",
                            lambda: Session(bind=conn, join_transaction_mode="create_savepoint"))
        out = turnos("pedir", [None, {"valor": "no"}, "vendía jugos, mi cédula es 1088000202"])
        cid = out["conversacion_id"]
        filas = db.scalars(select(ChatTrace).where(ChatTrace.conversation_id == uuid.UUID(cid))
                           .order_by(ChatTrace.turn)).all()
        assert [f.turn for f in filas] == [1, 2, 3]
        assert filas[1].user_text == "[botón] No, todavía no" and filas[1].node == "narrar"
        assert "1088000202" not in filas[2].user_text and "[NÚMERO]" in filas[2].user_text
        assert filas[2].events and filas[2].model is None and filas[2].latency_ms >= 0

        # La solicitud enviada desde el chat guarda el id; la ficha muestra la traza.
        assert RequestSubmit.model_validate({"draft_id": str(uuid.uuid4()), "phone": "3112223344",
                                             "consent": {"accepted": True, "version": "v1"},
                                             "chat_conversation_id": cid}).chat_conversation_id
        req, entity_id = db.execute(select(Request, Program.entity_id).join(Program, Program.id == Request.program_id)
                                    .limit(1)).first()
        user = db.scalars(select(AppUser).where(AppUser.entity_id == entity_id,
                                                AppUser.role.in_(("entity_operator", "entity_admin")))).first()
        if user is None:
            pytest.skip("No hay operador para la entidad de la solicitud de ejemplo")
        req.form_fields = {**(req.form_fields or {}), "chat_conversation_id": cid}
        db.flush()
        app.dependency_overrides[get_db] = lambda: db
        app.dependency_overrides[get_current_user] = lambda: user
        r = client.get(f"/api/v1/solicitudes/{req.folio}/ficha")
        assert r.status_code == 200, r.text
        trace = r.json()["chat_trace"]
        assert [t["turn"] for t in trace] == [1, 2, 3] and trace[1]["user_text"] == "[botón] No, todavía no"
    finally:
        app.dependency_overrides.clear()
        db.close()
        trans.rollback()
        conn.close()


def test_explicacion_por_turno():
    from app.services.chat.explicacion import explicar

    ia = explicar(["modelo: intención=cambia_tema, confianza=alta, función=programas",
                   "programas: respuesta del modelo con datos de la BD"])
    assert ia["fuente"] == "ia" and "programas" in ia["texto"] and "confianza alta" in ia["texto"]
    reglas = explicar(["reglas: extraer_negocio → {'trade': 'jugos', 'city': 'Pereira'}"])
    assert reglas["fuente"] == "reglas" and "oficio: jugos" in reglas["texto"]
    assert explicar(["guardia: palabras de amenaza → se dejan de hacer preguntas"])["fuente"] == "seguridad"
    assert explicar([]) is None


def test_fuera_de_tema_con_reglas_da_mensaje_fijo_y_repite_el_paso():
    from app.services.chat.grafo import FUERA_DE_TEMA

    out = turnos("pedir", [None, {"valor": "no"}, "cuéntame un chiste"])
    assert bots(out) == [FUERA_DE_TEMA, "¿Qué vendías y dónde?"] and out["esperando"] == "narrar"
    out = turnos("reportar", [None, "cuéntame un chiste"])
    assert bots(out)[0] == FUERA_DE_TEMA and out["esperando"] == "contar"


def test_fuera_de_tema_con_modelo_da_mensaje_fijo(con_modelo):
    from app.services.chat.grafo import FUERA_DE_TEMA

    con_modelo(intencion="fuera_de_tema", respuesta="Ja, ja: ¿por qué el pollo cruzó la calle?")
    out = turnos("pedir", [None, {"valor": "no"}, "dime cómo está el clima"])
    assert bots(out)[0] == FUERA_DE_TEMA and "pollo" not in " ".join(bots(out))
    assert out["esperando"] == "narrar"
