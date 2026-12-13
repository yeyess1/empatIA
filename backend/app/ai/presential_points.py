"""Puntos de atención presencial sugeridos (k-mediana continua / Weber multi-punto).

En municipios donde la encuesta del MinTIC reporta problemas TIC tras el terremoto, la
ciudadanía no puede usar la app web: la entidad abre puntos presenciales donde se llenan
solicitudes en papel/Excel que luego se cargan masivamente. Este módulo sugiere dónde ubicar
K puntos en un departamento minimizando la distancia ponderada Σ w·d a los municipios.

Python puro (sin numpy) para que corra liviano en Vercel. Determinista: misma entrada,
misma salida.
"""

from __future__ import annotations

import json
import math
import random
import unicodedata
from functools import lru_cache
from pathlib import Path

DATA_FILE = Path(__file__).resolve().parent / "data" / "connectivity_municipalities.json"

WEIGHT_MENTIONS = 0.6
WEIGHT_NEW_REQUESTS = 0.4

EARTH_RADIUS_KM = 6371.0088
RANDOM_SEED = 20261213
N_RESTARTS = 8
MAX_COOPER_ITERATIONS = 100
MAX_WEISZFELD_ITERATIONS = 500
WEISZFELD_TOL_KM = 1e-6
METHOD_NAME = "Weber multi-punto (Cooper + Weiszfeld)"


# --------------------------------------------------------------------------- datos


def _normalize(text: str) -> str:
    text = unicodedata.normalize("NFKD", text.strip().upper())
    text = "".join(c for c in text if not unicodedata.combining(c))
    return " ".join("".join(c if c.isalnum() else " " for c in text).split())


@lru_cache(maxsize=1)
def _load() -> tuple[dict, ...]:
    rows = json.loads(DATA_FILE.read_text(encoding="utf-8"))
    rows.sort(key=lambda r: r["divipola_code"])
    return tuple(rows)


def _department_rows(department_name: str) -> list[dict]:
    target = _normalize(department_name)
    rows = [dict(r) for r in _load() if _normalize(r["department_name"]) == target]
    if not rows:
        available = ", ".join(d["department_name"] for d in list_departments())
        raise ValueError(
            f"No hay datos de conectividad para el departamento «{department_name}». "
            f"Departamentos disponibles: {available}."
        )
    return rows


def list_departments() -> list[dict]:
    """Departamentos con municipios reportados, ordenados por menciones (desc)."""
    agg: dict[str, dict] = {}
    for r in _load():
        d = agg.setdefault(
            r["department_name"],
            {"department_name": r["department_name"], "municipalities": 0, "mentions": 0},
        )
        d["municipalities"] += 1
        d["mentions"] += r["mentions"]
    return sorted(agg.values(), key=lambda d: (-d["mentions"], d["department_name"]))


# --------------------------------------------------------------------------- geometría


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp, dl = p2 - p1, math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * EARTH_RADIUS_KM * math.asin(min(1.0, math.sqrt(a)))


class _Plane:
    """Proyección equirectangular local (km) centrada en el departamento.

    Weiszfeld se resuelve en el plano (exacto para distancia euclidiana); a escala de un
    departamento (< 300 km) la diferencia con haversine es despreciable. Costos y
    distancias reportadas se calculan siempre con haversine.
    """

    def __init__(self, lat0: float, lon0: float) -> None:
        self.lat0, self.lon0 = lat0, lon0
        self.kx = math.radians(1) * EARTH_RADIUS_KM * math.cos(math.radians(lat0))
        self.ky = math.radians(1) * EARTH_RADIUS_KM

    def to_xy(self, lat: float, lon: float) -> tuple[float, float]:
        return ((lon - self.lon0) * self.kx, (lat - self.lat0) * self.ky)

    def to_latlon(self, x: float, y: float) -> tuple[float, float]:
        return (self.lat0 + y / self.ky, self.lon0 + x / self.kx)


def _weiszfeld(pts: list[tuple[float, float]], w: list[float]) -> tuple[float, float]:
    """Punto de Weber (mediana geométrica ponderada) en el plano."""
    if len(pts) == 1:
        return pts[0]
    total = sum(w)
    x = sum(wi * p[0] for wi, p in zip(w, pts)) / total
    y = sum(wi * p[1] for wi, p in zip(w, pts)) / total
    for _ in range(MAX_WEISZFELD_ITERATIONS):
        num_x = num_y = den = 0.0
        coincident = None
        for i, (px, py) in enumerate(pts):
            d = math.hypot(x - px, y - py)
            if d < 1e-12:
                coincident = i
                continue
            num_x += w[i] * px / d
            num_y += w[i] * py / d
            den += w[i] / d
        if coincident is not None:
            # Criterio de optimalidad en un vértice: |Σ w_j (p_j - v)/d_j| <= w_v.
            vx, vy = pts[coincident]
            gx = num_x - den * vx
            gy = num_y - den * vy
            if math.hypot(gx, gy) <= w[coincident]:
                return (vx, vy)
        if den == 0:
            return (x, y)
        nx, ny = num_x / den, num_y / den
        if math.hypot(nx - x, ny - y) < WEISZFELD_TOL_KM:
            return (nx, ny)
        x, y = nx, ny
    return (x, y)


# --------------------------------------------------------------------------- modelo


def _weights(rows: list[dict], new_requests: dict[str, int] | None) -> None:
    reqs = {str(k).strip().zfill(5): max(0, int(v)) for k, v in (new_requests or {}).items()}
    max_m = max(r["mentions"] for r in rows) or 1
    for r in rows:
        r["new_requests"] = reqs.get(r["divipola_code"], 0)
    max_n = max(r["new_requests"] for r in rows)
    for r in rows:
        if max_n > 0:
            r["weight"] = WEIGHT_MENTIONS * r["mentions"] / max_m + WEIGHT_NEW_REQUESTS * r[
                "new_requests"
            ] / max_n
        else:
            # Sin solicitudes nuevas: solo menciones, renormalizado (0.6/0.6 = 1).
            r["weight"] = r["mentions"] / max_m


def _cost(lat: float, lon: float, rows: list[dict]) -> float:
    return sum(r["weight"] * haversine_km(lat, lon, r["lat"], r["lon"]) for r in rows)


def _assign(centers: list[tuple[float, float]], rows: list[dict]) -> list[int]:
    out = []
    for r in rows:
        dists = [haversine_km(c[0], c[1], r["lat"], r["lon"]) for c in centers]
        out.append(min(range(len(centers)), key=lambda j: (dists[j], j)))
    return out


def _kmeanspp(rows: list[dict], k: int, rng: random.Random, first_heaviest: bool) -> list[int]:
    n = len(rows)
    if first_heaviest:
        chosen = [max(range(n), key=lambda i: (rows[i]["weight"], -i))]
    else:
        chosen = [rng.choices(range(n), weights=[r["weight"] for r in rows])[0]]
    while len(chosen) < k:
        scores = []
        for i, r in enumerate(rows):
            d = min(haversine_km(r["lat"], r["lon"], rows[c]["lat"], rows[c]["lon"]) for c in chosen)
            scores.append(0.0 if i in chosen else r["weight"] * d * d)
        if sum(scores) <= 0:
            rest = [i for i in range(n) if i not in chosen]
            chosen.append(rest[0])
        else:
            chosen.append(rng.choices(range(n), weights=scores)[0])
    return chosen


def _cooper(rows: list[dict], k: int, init: list[int], plane: _Plane) -> tuple[list, list, float, int]:
    centers = [(rows[i]["lat"], rows[i]["lon"]) for i in init]
    xy = [plane.to_xy(r["lat"], r["lon"]) for r in rows]
    assign = _assign(centers, rows)
    iterations = 0
    for iterations in range(1, MAX_COOPER_ITERATIONS + 1):
        new_centers = []
        for j in range(k):
            members = [i for i, a in enumerate(assign) if a == j]
            if not members:
                # Grupo vacío: reubicar en el municipio que más aporta al costo.
                far = max(
                    range(len(rows)),
                    key=lambda i: (
                        rows[i]["weight"]
                        * haversine_km(*centers[assign[i]], rows[i]["lat"], rows[i]["lon"]),
                        -i,
                    ),
                )
                new_centers.append((rows[far]["lat"], rows[far]["lon"]))
                continue
            px, py = _weiszfeld([xy[i] for i in members], [rows[i]["weight"] for i in members])
            new_centers.append(plane.to_latlon(px, py))
        centers = new_centers
        new_assign = _assign(centers, rows)
        if new_assign == assign:
            break
        assign = new_assign
    cost = sum(
        rows[i]["weight"] * haversine_km(*centers[a], rows[i]["lat"], rows[i]["lon"])
        for i, a in enumerate(assign)
    )
    return centers, assign, cost, iterations


def _r1(x: float) -> float:
    return round(x + 0.0, 1)


def optimize(department_name: str, k: int, new_requests: dict[str, int] | None = None) -> dict:
    """Sugiere K puntos presenciales en el departamento. Devuelve GeoJSON FeatureCollection."""
    rows = _department_rows(department_name)
    n = len(rows)
    k_req = int(k)
    k_eff = max(1, min(k_req, n))
    _weights(rows, new_requests)

    lat0 = sum(r["lat"] for r in rows) / n
    lon0 = sum(r["lon"] for r in rows) / n
    plane = _Plane(lat0, lon0)

    best = None
    for restart in range(N_RESTARTS):
        rng = random.Random(RANDOM_SEED + restart)
        init = _kmeanspp(rows, k_eff, rng, first_heaviest=restart == 0)
        res = _cooper(rows, k_eff, init, plane)
        if best is None or res[2] < best[2] - 1e-9:
            best = res
    centers, assign, cost, iterations = best

    total_w = sum(r["weight"] for r in rows)
    for i, r in enumerate(rows):
        r["distance_km"] = haversine_km(*centers[assign[i]], r["lat"], r["lon"])

    # Resumen por punto y ranking por peso servido.
    stats = []
    for j, (clat, clon) in enumerate(centers):
        members = [r for i, r in enumerate(rows) if assign[i] == j]
        if not members:
            continue
        w_served = sum(r["weight"] for r in members)
        nearest = min(rows, key=lambda r: (haversine_km(clat, clon, r["lat"], r["lon"]), r["divipola_code"]))
        stats.append(
            {
                "j": j,
                "lat": clat,
                "lon": clon,
                "nearest": nearest,
                "members": members,
                "weight_served": w_served,
                "mentions_served": sum(r["mentions"] for r in members),
                "new_requests_served": sum(r["new_requests"] for r in members),
                "wmean": sum(r["weight"] * r["distance_km"] for r in members) / w_served,
                "max": max(r["distance_km"] for r in members),
            }
        )
    stats.sort(key=lambda s: (-s["weight_served"], -s["mentions_served"], s["nearest"]["divipola_code"]))
    rank_of = {s["j"]: rank for rank, s in enumerate(stats, start=1)}

    features = []
    for rank, s in enumerate(stats, start=1):
        features.append(
            {
                "type": "Feature",
                "geometry": {"type": "Point", "coordinates": [round(s["lon"], 5), round(s["lat"], 5)]},
                "properties": {
                    "kind": "service_point",
                    "rank": rank,
                    "nearest_municipality_code": s["nearest"]["divipola_code"],
                    "nearest_municipality_name": s["nearest"]["municipality_name"],
                    "municipalities_served": len(s["members"]),
                    "mentions_served": s["mentions_served"],
                    "new_requests_served": s["new_requests_served"],
                    "weight_served": round(s["weight_served"], 2),
                    "weighted_mean_distance_km": _r1(s["wmean"]),
                    "max_distance_km": _r1(s["max"]),
                },
            }
        )
    for i, r in enumerate(rows):
        features.append(
            {
                "type": "Feature",
                "geometry": {"type": "Point", "coordinates": [round(r["lon"], 5), round(r["lat"], 5)]},
                "properties": {
                    "kind": "municipality",
                    "divipola_code": r["divipola_code"],
                    "municipality_name": r["municipality_name"],
                    "mentions": r["mentions"],
                    "new_requests": r["new_requests"],
                    "weight": round(r["weight"], 2),
                    "assigned_rank": rank_of[assign[i]],
                    "distance_km": _r1(r["distance_km"]),
                },
            }
        )

    # Línea base: un solo punto en la capital departamental (código DDD001) o en el centroide.
    capital = next((r for r in rows if r["divipola_code"].endswith("001")), None)
    b_lat, b_lon = (capital["lat"], capital["lon"]) if capital else (lat0, lon0)
    baseline = _cost(b_lat, b_lon, rows) / total_w
    wmean = cost / total_w
    improvement = (baseline - wmean) / baseline * 100 if baseline > 0 else 0.0

    return {
        "type": "FeatureCollection",
        "features": features,
        "summary": {
            "department_name": rows[0]["department_name"],
            "points_requested": k_req,
            "points_used": len(stats),
            "municipalities": n,
            "total_mentions": sum(r["mentions"] for r in rows),
            "total_new_requests": sum(r["new_requests"] for r in rows),
            "objective_weighted_km": _r1(cost),
            "weighted_mean_distance_km": _r1(wmean),
            "baseline_weighted_mean_distance_km": _r1(baseline),
            "improvement_pct": _r1(improvement),
            "iterations": iterations,
            "method": METHOD_NAME,
            "weights": {"mentions": WEIGHT_MENTIONS, "new_requests": WEIGHT_NEW_REQUESTS},
        },
    }
