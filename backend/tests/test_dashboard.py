"""Tablero público (Flujo 7) contra la BD real: solo lectura, sin sesión."""

from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def _visible_counts(metrics):
    return [m["value"] for m in metrics if not m["suppressed"]]


def test_tablero_pereira_con_indicadores_y_supresion():
    res = client.get("/api/v1/tablero", params={"municipio": "66001"})
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["summary"].startswith("En Pereira se han apoyado")
    ind = body["indicators"]
    assert ind["people_supported"]["value"] > 0
    assert ind["money_delivered_cop"]["value"] > 0
    # Las entregas en especie no suman pesos: se cuentan aparte (con la misma regla k de privacidad)
    assert "in_kind_deliveries" in ind and "display" in ind["in_kind_deliveries"]
    assert all("in_kind_deliveries" in g for g in body["by_support_type"])
    assert ind["registered_total"]["value"] > 0
    assert ind["affected_attended_pct"] is None and "RUD" in ind["affected_attended_note"]
    assert body["by_support_type"] and body["by_entity"] and body["programs"]
    assert body["comunas"] and all(c["municipality_code"] == "66001" for c in body["comunas"])
    for c in body["comunas"]:
        metrics = [c["people_supported"], c["registered"], c["registered_without_support"]]
        assert all(v >= 10 for v in _visible_counts(metrics))
        assert all(m["display"] == "<10" for m in metrics if m["suppressed"])
        if c["people_supported"]["suppressed"]:
            assert c["amount_cop"]["value"] is None


def test_filtro_que_deja_grupo_chico_se_suprime():
    # La Fundación Ejemplo casi no entrega kits: el grupo queda < 10 y su monto también se oculta.
    ents = client.get("/api/v1/tablero").json()["options"]["entities"]
    fundacion = next(e["value"] for e in ents if e["label"] == "Fundación Ejemplo")
    res = client.get("/api/v1/tablero", params={"municipio": "pereira", "entidad": fundacion,
                                                 "tipo": "humanitarian_kit"})
    assert res.status_code == 200, res.text
    ind = res.json()["indicators"]
    assert ind["people_supported"] == {"value": None, "suppressed": True, "display": "<10"}
    assert ind["money_delivered_cop"]["value"] is None and ind["money_delivered_cop"]["suppressed"]


def test_mapa_devuelve_featurecollection():
    res = client.get("/api/v1/tablero/mapa", params={"municipio": "66001"})
    assert res.status_code == 200, res.text
    fc = res.json()
    assert fc["type"] == "FeatureCollection" and fc["features"]
    f = fc["features"][0]
    assert f["geometry"]["type"] in ("Polygon", "MultiPolygon")
    props = f["properties"]
    assert props["people_supported"] is None or props["people_supported"] >= 10
