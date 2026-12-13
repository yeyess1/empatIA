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


def _entity_labels(body):
    return {e["label"] for e in body["options"]["entities"]}


def test_entidades_del_filtro_segun_la_ciudad():
    # Relación entidad ↔ municipio: en Cali no se ofrece la Alcaldía de Pereira (no entrega ni tiene programas allí).
    cali = client.get("/api/v1/tablero", params={"municipio": "76001"}).json()
    labels = _entity_labels(cali)
    assert "Alcaldía de Santiago de Cali" in labels
    assert "Alcaldía de Pereira" not in labels
    # Toda entidad con entregas en la ciudad está en el filtro.
    assert {b["label"] for b in cali["by_entity"]} <= labels
    # Sin ciudad se ofrecen todas las que operan en alguna.
    todas = _entity_labels(client.get("/api/v1/tablero").json())
    assert labels < todas and "Alcaldía de Pereira" in todas


def test_opciones_de_comuna_solo_con_ciudad():
    assert client.get("/api/v1/tablero").json()["options"]["comunas"] == []
    pereira = client.get("/api/v1/tablero", params={"municipio": "66001"}).json()
    ids = {c["comuna_id"] for c in pereira["comunas"]}
    assert {o["value"] for o in pereira["options"]["comunas"]} == ids


def test_filtro_de_comuna_acota_cifras_y_conserva_la_ciudad_en_la_tabla():
    pereira = client.get("/api/v1/tablero", params={"municipio": "66001"}).json()
    comuna = next(c for c in pereira["comunas"] if not c["people_supported"]["suppressed"])
    res = client.get("/api/v1/tablero", params={"municipio": "66001", "comuna": comuna["comuna_id"]})
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["filters"]["comuna"] == comuna["comuna_id"]
    assert body["filters"]["comuna_name"] == comuna["name"]
    assert body["summary"].startswith("En la comuna")
    assert body["indicators"]["people_supported"] == comuna["people_supported"]
    assert body["indicators"]["people_supported"]["value"] < pereira["indicators"]["people_supported"]["value"]
    # Tabla y mapa: toda la ciudad, como contexto.
    assert len(body["comunas"]) == len(pereira["comunas"])
    mapa = client.get("/api/v1/tablero/mapa", params={"municipio": "66001", "comuna": comuna["comuna_id"]}).json()
    assert len(mapa["features"]) == len(pereira["comunas"])


def test_comuna_sin_ciudad_toma_su_municipio_y_de_otra_ciudad_falla():
    cali = client.get("/api/v1/tablero", params={"municipio": "76001"}).json()
    comuna_cali = cali["options"]["comunas"][0]["value"]
    sola = client.get("/api/v1/tablero", params={"comuna": comuna_cali}).json()
    assert sola["filters"]["municipio"] == "76001"
    res = client.get("/api/v1/tablero", params={"municipio": "66001", "comuna": comuna_cali})
    assert res.status_code == 422 and "no pertenece a Pereira" in res.json()["detail"]
