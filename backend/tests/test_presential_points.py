"""Pruebas del modelo de puntos de atención presencial (Weber multi-punto)."""

import math

import pytest

from app.ai.presential_points import (
    _department_rows,
    haversine_km,
    list_departments,
    optimize,
)


def _points(fc):
    return [f for f in fc["features"] if f["properties"]["kind"] == "service_point"]


def _munis(fc):
    return [f for f in fc["features"] if f["properties"]["kind"] == "municipality"]


def test_list_departments_sorted_by_mentions():
    deps = list_departments()
    assert len(deps) >= 5
    mentions = [d["mentions"] for d in deps]
    assert mentions == sorted(mentions, reverse=True)
    assert sum(mentions) == 311


def test_coordinates_plausible():
    for r in _department_rows("RISARALDA") + _department_rows("CHOCÓ"):
        assert 2 <= r["lat"] <= 9 and -78 <= r["lon"] <= -73


def test_contract_caldas_k3():
    fc = optimize("CALDAS", 3)
    assert fc["type"] == "FeatureCollection"
    pts = _points(fc)
    assert [p["properties"]["rank"] for p in pts] == [1, 2, 3]
    assert fc["features"][:3] == pts  # service_point primero
    served = [p["properties"]["weight_served"] for p in pts]
    assert served == sorted(served, reverse=True)
    for key in (
        "nearest_municipality_code", "nearest_municipality_name", "municipalities_served",
        "mentions_served", "new_requests_served", "weight_served",
        "weighted_mean_distance_km", "max_distance_km",
    ):
        assert key in pts[0]["properties"]
    m = _munis(fc)[0]["properties"]
    assert set(m) == {
        "kind", "divipola_code", "municipality_name", "mentions", "new_requests",
        "weight", "assigned_rank", "distance_km",
    }
    s = fc["summary"]
    assert s["department_name"] == "CALDAS" and s["points_used"] == 3
    assert s["municipalities"] == len(_munis(fc))
    assert sum(p["properties"]["municipalities_served"] for p in pts) == s["municipalities"]
    assert s["weighted_mean_distance_km"] <= s["baseline_weighted_mean_distance_km"]
    assert s["weights"] == {"mentions": 0.6, "new_requests": 0.4}


def test_deterministic():
    reqs = {"66001": 30, "66170": 5}
    assert optimize("RISARALDA", 3, reqs) == optimize("risaralda", 3, reqs)


def test_k1_is_weber_point():
    fc = optimize("VALLE DEL CAUCA", 1)
    (p,) = _points(fc)
    lon, lat = p["geometry"]["coordinates"]
    rows = {f["properties"]["divipola_code"]: f for f in _munis(fc)}
    src = {r["divipola_code"]: r for r in _department_rows("VALLE DEL CAUCA")}
    max_m = max(r["mentions"] for r in src.values())

    def cost(la, lo):
        return sum(
            r["mentions"] / max_m * haversine_km(la, lo, r["lat"], r["lon"]) for r in src.values()
        )

    c0 = cost(lat, lon)
    step = 0.01  # ~1 km
    for dla, dlo in ((step, 0), (-step, 0), (0, step), (0, -step), (step, step), (-step, -step)):
        assert c0 <= cost(lat + dla, lon + dlo) + 1e-6
    assert len(rows) == fc["summary"]["municipalities"]


def test_k_clamped():
    n = len(_department_rows("QUINDÍO"))
    big = optimize("QUINDÍO", 999)
    assert big["summary"]["points_requested"] == 999
    assert big["summary"]["points_used"] == n
    zero = optimize("QUINDÍO", 0)
    assert zero["summary"]["points_used"] == 1


def test_k_equals_n_puts_point_on_each_municipality():
    n = len(_department_rows("CALDAS"))
    fc = optimize("CALDAS", n)
    assert len(_points(fc)) == n
    assert all(m["properties"]["distance_km"] == 0 for m in _munis(fc))
    assert fc["summary"]["objective_weighted_km"] == 0
    assert {p["properties"]["nearest_municipality_code"] for p in _points(fc)} == {
        m["properties"]["divipola_code"] for m in _munis(fc)
    }


def test_new_requests_pull_the_point():
    rows = _department_rows("CHOCÓ")
    far = min(rows, key=lambda r: r["lat"])  # municipio más al sur
    base = _points(optimize("CHOCÓ", 1))[0]["geometry"]["coordinates"]
    pulled_fc = optimize("CHOCÓ", 1, {far["divipola_code"]: 500})
    pulled = _points(pulled_fc)[0]["geometry"]["coordinates"]

    def dist(c):
        return haversine_km(c[1], c[0], far["lat"], far["lon"])

    assert dist(pulled) < dist(base) - 1
    assert pulled_fc["summary"]["total_new_requests"] == 500
    m = next(f for f in _munis(pulled_fc) if f["properties"]["divipola_code"] == far["divipola_code"])
    assert m["properties"]["new_requests"] == 500
    assert math.isclose(m["properties"]["weight"], round(0.6 * far["mentions"] / max(r["mentions"] for r in rows) + 0.4, 2))


def test_unknown_department_raises():
    with pytest.raises(ValueError, match="departamento"):
        optimize("ATLÁNTIDA", 3)
