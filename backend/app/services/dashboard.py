"""Tablero público (Flujo 7, Módulo 4): agregados por comuna calculados en SQL, con supresión k < 10.

Reglas de protección:
- Solo se agregan entregas con `status <> 'cancelled'`.
- Todo conteo de personas < K (incluido 0) tras los filtros se devuelve suprimido («<10»), y el monto
  del mismo grupo también. Nunca se devuelve una persona, un documento ni un barrio.

Filtro de comuna: acota indicadores, barras, programas, registrados y duplicados. La tabla y el mapa por
comuna siguen mostrando toda la ciudad (contexto), y el front resalta la comuna elegida.
Entidades del filtro: solo las que operan en el alcance geográfico (entregas allí o un programa que lo cubre).
"""

import re
import uuid
from dataclasses import dataclass
from types import SimpleNamespace
from typing import Any

from sqlalchemy import text
from sqlalchemy.orm import Session

from app.models import Comuna, Entity, Municipality
from app.schemas.dashboard import (
    ComunaFeature, ComunaFeatureCollection, ComunaFeatureProperties, ComunaRow, DashboardFilters, DashboardOut,
    FilterOptions, GroupBar, Indicators, Metric, OptionOut, ProgramBudget,
)
from app.services.labels import SUPPORT_TYPE_LABELS, label
from app.services.requests import resolve_municipality

K = 10
SIMPLIFY_TOLERANCE = 0.0003  # grados, solo para aligerar el polígono (no es una medida)
PRIVACY_NOTE = (
    "Solo mostramos cifras agregadas por comuna. Los grupos con menos de 10 personas aparecen como «<10» "
    "para que nadie pueda ser identificado."
)
RUD_NOTE = "Sin datos RUD: aún no hay un censo oficial de afectados para calcular este porcentaje."
PUBLIC_ENTITY_KINDS = ("public", "foundation", "company")


class DashboardError(Exception):
    def __init__(self, status_code: int, message: str):
        super().__init__(message)
        self.status_code = status_code
        self.message = message


@dataclass
class Scope:
    municipality: Municipality | None
    entity: Entity | None
    support_type: str | None
    comuna: Comuna | None = None

    def delivery_where(self, alias: str = "d", *, with_comuna: bool = True) -> tuple[str, dict[str, Any]]:
        clauses = [f"{alias}.status <> 'cancelled'"]
        params: dict[str, Any] = {}
        if self.municipality is not None:
            clauses.append(f"{alias}.municipality_code = :muni")
            params["muni"] = self.municipality.divipola_code
        if with_comuna and self.comuna is not None:
            clauses.append(f"{alias}.comuna_id = :comuna")
            params["comuna"] = self.comuna.id
        if self.entity is not None:
            clauses.append(f"{alias}.entity_id = :ent")
            params["ent"] = self.entity.id
        if self.support_type is not None:
            clauses.append(f"{alias}.support_type = :tipo")
            params["tipo"] = self.support_type
        return " AND ".join(clauses), params


# --- Formato -----------------------------------------------------------------------------------


def fmt_int(n: int) -> str:
    return f"{n:,}".replace(",", ".")


def fmt_cop(n: int) -> str:
    if n >= 1_000_000:
        millions = n / 1_000_000
        text_ = f"{millions:,.1f}".replace(",", "_").replace(".", ",").replace("_", ".")
        return f"$ {text_.removesuffix(',0')} millones"
    return f"$ {fmt_int(n)}"


def people_metric(n: int) -> Metric:
    if n < K:
        return Metric(value=None, suppressed=True, display=f"<{K}")
    return Metric(value=n, suppressed=False, display=fmt_int(n))


def amount_metric(amount: int, people: int) -> Metric:
    """El monto se suprime junto con su grupo de personas."""
    if people < K:
        return Metric(value=None, suppressed=True, display=f"<{K} personas")
    return Metric(value=amount, suppressed=False, display=fmt_cop(amount))


def count_metric(n: int) -> Metric:
    """Conteos de eventos (duplicados evitados): misma regla k para no aislar casos."""
    return people_metric(n)


# --- Filtros -----------------------------------------------------------------------------------


def resolve_scope(
    db: Session, *, municipio: str | None, entidad: uuid.UUID | None, tipo: str | None,
    comuna: uuid.UUID | None = None,
) -> Scope:
    muni = None
    if municipio:
        muni = resolve_municipality(db, municipio)
        if muni is None:
            raise DashboardError(404, "Ese municipio no está en EmpatIA. Elige Pereira, Manizales o Cali.")
    comuna_row = None
    if comuna is not None:
        comuna_row = db.get(Comuna, comuna)
        if comuna_row is None:
            raise DashboardError(404, "Esa comuna no está en EmpatIA.")
        if muni is None:
            muni = db.get(Municipality, comuna_row.municipality_code)
        elif comuna_row.municipality_code != muni.divipola_code:
            raise DashboardError(422, f"La comuna {comuna_row.name} no pertenece a {muni.name}.")
    entity = None
    if entidad is not None:
        entity = db.get(Entity, entidad)
        if entity is None or entity.kind not in PUBLIC_ENTITY_KINDS:
            raise DashboardError(404, "Esa entidad no entrega apoyos en EmpatIA.")
    if tipo and tipo not in SUPPORT_TYPE_LABELS:
        raise DashboardError(422, "Ese tipo de apoyo no existe. Usa uno de: " + ", ".join(SUPPORT_TYPE_LABELS) + ".")
    return Scope(municipality=muni, entity=entity, support_type=tipo or None, comuna=comuna_row)


_MUNIS_SQL = "SELECT divipola_code AS code, name FROM municipality ORDER BY name"


def _entities_sql(scope: Scope) -> tuple[str, dict[str, Any]]:
    """Entidades que operan en el alcance geográfico: con entregas allí o con un programa que lo cubre.

    Así, al elegir Cali no aparece la Alcaldía de Pereira (no entrega ni tiene programas en Cali).
    """
    d_clauses = ["d.entity_id = e.id", "d.status <> 'cancelled'"]
    p_clauses = ["p.entity_id = e.id"]
    params: dict[str, Any] = {}
    if scope.municipality is not None:
        d_clauses.append("d.municipality_code = :muni")
        p_clauses.append(":muni = ANY(p.municipalities)")
        params["muni"] = scope.municipality.divipola_code
    if scope.comuna is not None:
        d_clauses.append("d.comuna_id = :comuna")
        p_clauses.append("(p.comuna_ids IS NULL OR :comuna = ANY(p.comuna_ids))")
        params["comuna"] = scope.comuna.id
    return f"""
        SELECT e.id, e.name,
               e.kind IN ('public', 'foundation', 'company')
               AND (EXISTS (SELECT 1 FROM delivery d WHERE {' AND '.join(d_clauses)})
                    OR EXISTS (SELECT 1 FROM program p WHERE {' AND '.join(p_clauses)})) AS selectable
        FROM entity e ORDER BY e.name
    """, params


def _natural(name: str) -> list[Any]:
    """«Comuna 2» antes que «Comuna 10»."""
    return [int(t) if t.isdigit() else t.lower() for t in re.split(r"(\d+)", name)]


def _options(munis: list[Any], entities: list[Any], comunas: list[Any], scope: Scope) -> FilterOptions:
    return FilterOptions(
        municipalities=[OptionOut(value=m.code, label=m.name) for m in munis],
        entities=[OptionOut(value=str(e.id), label=e.name) for e in entities if e.selectable],
        support_types=[OptionOut(value=k, label=v) for k, v in SUPPORT_TYPE_LABELS.items()],
        comunas=[OptionOut(value=str(c.id), label=c.name) for c in sorted(comunas, key=lambda c: _natural(c.name))]
        if scope.municipality is not None else [],
    )


# --- Consultas agregadas -----------------------------------------------------------------------


def _delivery_groups_sql(scope: Scope) -> tuple[str, dict[str, Any]]:
    where, params = scope.delivery_where()
    return f"""
        SELECT GROUPING(d.support_type) AS g_type, GROUPING(d.entity_id) AS g_ent,
               GROUPING(d.program_id) AS g_prog,
               d.support_type, d.entity_id, d.program_id,
               count(DISTINCT d.person_key) AS people, coalesce(sum(d.amount_cop), 0)::bigint AS amount,
               count(*) FILTER (WHERE d.in_kind) AS in_kind
        FROM delivery d
        WHERE {where}
        GROUP BY GROUPING SETS ((), (d.support_type), (d.entity_id), (d.program_id))
    """, params


def _registered_sql(scope: Scope) -> tuple[str, dict[str, Any]]:
    """Filas: total (g=1) y por formalidad, con registrados y sin apoyo."""
    where, params = scope.delivery_where()
    pu_clauses = ["TRUE"]
    if scope.municipality is not None:
        pu_clauses.append("pu.municipality_code = :muni")
    if scope.comuna is not None:
        pu_clauses.append("pu.comuna_id = :comuna")
    pu_where = " AND ".join(pu_clauses)
    return f"""
        WITH supported AS (SELECT DISTINCT d.person_key FROM delivery d WHERE {where})
        SELECT GROUPING(pu.formality) AS g, pu.formality,
               count(DISTINCT pu.person_key) AS registered,
               count(DISTINCT pu.person_key) FILTER (
                   WHERE NOT EXISTS (SELECT 1 FROM supported s WHERE s.person_key = pu.person_key)) AS gap
        FROM productive_unit pu
        WHERE {pu_where}
        GROUP BY GROUPING SETS ((), (pu.formality))
    """, params


def _duplicates_sql(scope: Scope) -> tuple[str, dict[str, Any]]:
    clauses = ["a.decision = 'cancelled'"]
    params: dict[str, Any] = {}
    if scope.municipality is not None:
        clauses.append("p.municipality_code = :muni")
        params["muni"] = scope.municipality.divipola_code
    if scope.comuna is not None:
        clauses.append("p.comuna_id = :comuna")
        params["comuna"] = scope.comuna.id
    if scope.entity is not None:
        clauses.append("a.entity_id = :ent")
        params["ent"] = scope.entity.id
    if scope.support_type is not None:
        clauses.append("a.support_type = :tipo")
        params["tipo"] = scope.support_type
    return (
        "SELECT count(*) FROM duplicate_alert a JOIN delivery p ON p.id = a.previous_delivery_id WHERE "
        + " AND ".join(clauses)
    ), params


def _programs_sql(scope: Scope) -> tuple[str, dict[str, Any]]:
    clauses = ["TRUE"]
    params: dict[str, Any] = {}
    if scope.municipality is not None:
        clauses.append(":muni = ANY(p.municipalities)")
        params["muni"] = scope.municipality.divipola_code
    if scope.comuna is not None:
        # comuna_ids NULL = el programa cubre todo el municipio.
        clauses.append("(p.comuna_ids IS NULL OR :comuna = ANY(p.comuna_ids))")
        params["comuna"] = scope.comuna.id
    if scope.entity is not None:
        clauses.append("p.entity_id = :ent")
        params["ent"] = scope.entity.id
    if scope.support_type is not None:
        clauses.append(":tipo = ANY(p.support_types)")
        params["tipo"] = scope.support_type
    return (
        "SELECT p.id, p.name, p.budget_cop, e.name AS entity_name FROM program p JOIN entity e ON e.id = p.entity_id "
        "WHERE " + " AND ".join(clauses) + " ORDER BY e.name, p.name"
    ), params


def _comuna_stats_sql(scope: Scope, *, with_geometry: bool = False) -> tuple[str, dict[str, Any]]:
    """Una fila por comuna del alcance: personas apoyadas, monto, registrados y brecha (sin supresión aún).

    Ignora el filtro de comuna a propósito: la tabla y el mapa muestran toda la ciudad como contexto.
    """
    where, params = scope.delivery_where(with_comuna=False)
    pu_where = "TRUE"
    comuna_where = "TRUE"
    if scope.municipality is not None:
        pu_where = "pu.municipality_code = :muni"
        comuna_where = "c.municipality_code = :muni"
    geom = ""
    if with_geometry:
        params["tol"] = SIMPLIFY_TOLERANCE
        geom = ", ST_AsGeoJSON(ST_SimplifyPreserveTopology(c.geom, :tol), 5)::json AS geometry"
    return f"""
        WITH fd AS (SELECT d.person_key, d.comuna_id, d.amount_cop FROM delivery d WHERE {where}),
        supported AS (SELECT DISTINCT person_key FROM fd),
        dc AS (SELECT comuna_id, count(DISTINCT person_key) AS people, sum(amount_cop)::bigint AS amount
               FROM fd GROUP BY comuna_id),
        rc AS (SELECT pu.comuna_id, count(DISTINCT pu.person_key) AS registered,
                      count(DISTINCT pu.person_key) FILTER (
                          WHERE NOT EXISTS (SELECT 1 FROM supported s WHERE s.person_key = pu.person_key)) AS gap
               FROM productive_unit pu WHERE {pu_where} GROUP BY pu.comuna_id)
        SELECT c.id, c.code, c.name, c.municipality_code, m.name AS municipality_name,
               coalesce(dc.people, 0) AS people, coalesce(dc.amount, 0) AS amount,
               coalesce(rc.registered, 0) AS registered, coalesce(rc.gap, 0) AS gap{geom}
        FROM comuna c
        JOIN municipality m ON m.divipola_code = c.municipality_code
        LEFT JOIN dc ON dc.comuna_id = c.id
        LEFT JOIN rc ON rc.comuna_id = c.id
        WHERE {comuna_where}
        ORDER BY m.name, c.name
    """, params


def _run(db: Session, parts: dict[str, tuple[str, dict[str, Any]]], scalars: tuple[str, ...] = ()) -> dict[str, Any]:
    """Ejecuta todas las consultas en UN solo viaje a la BD (cada una como json_agg en un SELECT)."""
    columns, params = [], {}
    for name, (sql, p) in parts.items():
        params.update(p)
        if name in scalars:
            columns.append(f"({sql}) AS {name}")
        else:
            columns.append(f"(SELECT coalesce(json_agg(row_to_json(q)), '[]'::json) FROM ({sql}) q) AS {name}")
    row = db.execute(text("SELECT " + ",\n".join(columns)), params).mappings().one()
    out: dict[str, Any] = {}
    for name in parts:
        out[name] = row[name] if name in scalars else [SimpleNamespace(**r) for r in row[name]]
    return out


def comuna_stats(db: Session, scope: Scope, *, with_geometry: bool = False) -> list[Any]:
    """Una fila por comuna del alcance: personas apoyadas, monto, registrados y brecha (sin supresión aún)."""
    return _run(db, {"comunas": _comuna_stats_sql(scope, with_geometry=with_geometry)})["comunas"]


# --- Respuestas --------------------------------------------------------------------------------


def _filters_out(scope: Scope) -> DashboardFilters:
    return DashboardFilters(
        municipio=scope.municipality.divipola_code if scope.municipality else None,
        municipio_name=scope.municipality.name if scope.municipality else None,
        entidad=scope.entity.id if scope.entity else None,
        entidad_name=scope.entity.name if scope.entity else None,
        tipo=scope.support_type,
        tipo_label=label(SUPPORT_TYPE_LABELS, scope.support_type) if scope.support_type else None,
        comuna=scope.comuna.id if scope.comuna else None,
        comuna_name=scope.comuna.name if scope.comuna else None,
    )


def in_kind_text(n: int) -> str:
    """«12 entregas en especie» (no suman pesos)."""
    return f"{fmt_int(n)} {'entrega' if n == 1 else 'entregas'} en especie"


def _summary(scope: Scope, people: int, amount: int, gap: int, in_kind: int = 0) -> str:
    if scope.comuna is not None and scope.municipality is not None:
        # «En la Comuna 3 de Cali» o «En la comuna Centro de Pereira».
        name = scope.comuna.name
        where = f"En la {name}" if name.lower().startswith("comuna") else f"En la comuna {name}"
        where += f" de {scope.municipality.name}"
    elif scope.municipality is not None:
        where = f"En {scope.municipality.name}"
    else:
        where = "En Pereira, Manizales y Cali"
    extra = [x for x in (scope.entity.name if scope.entity else None,
                         label(SUPPORT_TYPE_LABELS, scope.support_type) if scope.support_type else None) if x]
    qualifier = f" ({' · '.join(extra)})" if extra else ""
    if people < K:
        text_ = f"{where}{qualifier} se han apoyado menos de {K} personas con estos filtros."
    else:
        text_ = f"{where}{qualifier} se han apoyado {fmt_int(people)} personas con {fmt_cop(amount)}"
        text_ += f" y {in_kind_text(in_kind)}." if in_kind >= K else "."
    if gap >= K:
        text_ += f" {fmt_int(gap)} comerciantes registrados aún no reciben apoyo."
    return text_


def dashboard(db: Session, scope: Scope) -> DashboardOut:
    data = _run(db, {
        "groups": _delivery_groups_sql(scope),
        "registered": _registered_sql(scope),
        "duplicates": _duplicates_sql(scope),
        "programs": _programs_sql(scope),
        "comunas": _comuna_stats_sql(scope),
        "munis": (_MUNIS_SQL, {}),
        "entities": _entities_sql(scope),
    }, scalars=("duplicates",))
    groups = data["groups"]
    total = next((g for g in groups if g.g_type and g.g_ent and g.g_prog), None)
    people, amount = (total.people, total.amount) if total else (0, 0)
    in_kind = total.in_kind if total else 0

    registered = {(None if r.g else r.formality): (r.registered, r.gap) for r in data["registered"]}
    reg_total, gap_total = registered.get(None, (0, 0))
    duplicates = data["duplicates"]

    entity_names = {e.id: e.name for e in data["entities"]}
    by_type = sorted(
        (g for g in groups if not g.g_type), key=lambda g: (-g.amount, g.support_type)
    )
    by_entity = sorted((g for g in groups if not g.g_ent), key=lambda g: (-g.amount, str(g.entity_id)))
    by_program = {str(g.program_id): g for g in groups if not g.g_prog}

    programs = []
    for p in data["programs"]:
        g = by_program.get(str(p.id))
        p_people, p_amount = (g.people, g.amount) if g else (0, 0)
        delivered = amount_metric(p_amount, p_people)
        pct = None
        if not delivered.suppressed and p.budget_cop:
            pct = round(p_amount * 100 / p.budget_cop, 1)
        programs.append(ProgramBudget(
            program_id=p.id, name=p.name, entity_name=p.entity_name, budget_cop=p.budget_cop,
            delivered_cop=delivered, people=people_metric(p_people), executed_pct=pct,
        ))

    comunas = [
        ComunaRow(
            comuna_id=r.id, code=r.code, name=r.name, municipality_code=r.municipality_code,
            municipality_name=r.municipality_name, people_supported=people_metric(r.people),
            amount_cop=amount_metric(r.amount, r.people), registered=people_metric(r.registered),
            registered_without_support=people_metric(r.gap),
        )
        for r in data["comunas"]
    ]

    return DashboardOut(
        summary=_summary(scope, people, amount, gap_total, in_kind),
        filters=_filters_out(scope),
        options=_options(data["munis"], data["entities"], data["comunas"], scope),
        indicators=Indicators(
            people_supported=people_metric(people),
            money_delivered_cop=amount_metric(amount, people),
            in_kind_deliveries=count_metric(in_kind),
            registered_total=people_metric(reg_total),
            registered_formal=people_metric(registered.get("formal", (0, 0))[0]),
            registered_informal=people_metric(registered.get("informal", (0, 0))[0]),
            registered_without_support=people_metric(gap_total),
            duplicates_avoided=count_metric(duplicates),
            affected_attended_pct=None,
            affected_attended_note=RUD_NOTE,
        ),
        by_support_type=[
            GroupBar(key=g.support_type, label=label(SUPPORT_TYPE_LABELS, g.support_type),
                     people=people_metric(g.people), amount_cop=amount_metric(g.amount, g.people),
                     in_kind_deliveries=count_metric(g.in_kind))
            for g in by_type
        ],
        by_entity=[
            GroupBar(key=str(g.entity_id), label=entity_names.get(g.entity_id, "Entidad"),
                     people=people_metric(g.people), amount_cop=amount_metric(g.amount, g.people),
                     in_kind_deliveries=count_metric(g.in_kind))
            for g in by_entity
        ],
        programs=programs,
        comunas=comunas,
        k_threshold=K,
        privacy_note=PRIVACY_NOTE,
    )


def _visible(n: int) -> int | None:
    return None if n < K else n


def dashboard_map(db: Session, scope: Scope) -> ComunaFeatureCollection:
    features = []
    for r in comuna_stats(db, scope, with_geometry=True):
        if r.people < K:
            label_ = f"{r.name}: menos de {K} personas apoyadas"
        else:
            label_ = f"{r.name}: {fmt_int(r.people)} personas apoyadas con {fmt_cop(r.amount)}"
        features.append(ComunaFeature(
            geometry=r.geometry,
            properties=ComunaFeatureProperties(
                comuna_id=r.id, name=r.name, municipality_code=r.municipality_code,
                municipality_name=r.municipality_name,
                people_supported=_visible(r.people), people_supported_suppressed=r.people < K,
                amount_cop=r.amount if r.people >= K else None,
                registered=_visible(r.registered), registered_suppressed=r.registered < K,
                registered_without_support=_visible(r.gap), registered_without_support_suppressed=r.gap < K,
                label=label_,
            ),
        ))
    return ComunaFeatureCollection(features=features)
