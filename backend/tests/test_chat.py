"""Chat del comerciante (POST /api/v1/chat). No usa base de datos ni el modelo: corre con reglas."""

import pytest
from fastapi.testclient import TestClient

from app.core.config import settings
from app.main import app
from app.services.chat import estado as firma
from app.services.chat.privacidad import redactar

client = TestClient(app)


@pytest.fixture(autouse=True)
def sin_modelo(monkeypatch):
    monkeypatch.setattr(settings, "CHAT_LLM_ENABLED", False)
    monkeypatch.setattr(settings, "HMAC_SECRET", "test_hmac_secret")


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
