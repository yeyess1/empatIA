"use client";

import { useEffect, useMemo, useState } from "react";
import { projector, type BBox } from "@/components/features/dashboard/geo";
import { colombiaDepartments, type Department } from "@/components/features/dashboard/static-geo";
import type { MunicipalityProps, PointFeature, PresentialPlan, ServicePointProps } from "@/types/presential";

/** Hasta 5 colores categóricos; del 6.º punto en adelante se repite la paleta. */
const COLORS = ["var(--viz-cat-1)", "var(--viz-cat-2)", "var(--viz-cat-3)", "var(--viz-cat-4)", "var(--viz-cat-5)"];
export const pointColor = (rank: number) => COLORS[(rank - 1) % COLORS.length];

const normalize = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

function bboxOfPoints(coords: [number, number][]): BBox {
  const lons = coords.map((c) => c[0]);
  const lats = coords.map((c) => c[1]);
  const [w, e, s, n] = [Math.min(...lons), Math.max(...lons), Math.min(...lats), Math.max(...lats)];
  const padLon = Math.max((e - w) * 0.12, 0.15);
  const padLat = Math.max((n - s) * 0.12, 0.15);
  return [w - padLon, s - padLat, e + padLon, n + padLat];
}

/** Mapa sin librerías: contorno del departamento, municipios (tamaño = peso) y puntos sugeridos. */
export function PresentialMap({ plan }: { plan: PresentialPlan }) {
  const [departments, setDepartments] = useState<Department[]>([]);
  useEffect(() => {
    let alive = true;
    colombiaDepartments().then((d) => alive && setDepartments(d)).catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  const points = plan.features.filter((f): f is PointFeature<ServicePointProps> => f.properties.kind === "service_point");
  const towns = plan.features.filter((f): f is PointFeature<MunicipalityProps> => f.properties.kind === "municipality");
  const bbox = useMemo(() => bboxOfPoints(plan.features.map((f) => f.geometry.coordinates)), [plan]);
  const proj = useMemo(() => projector(bbox, 560, 12), [bbox]);
  const target = normalize(plan.summary.department_name);
  const maxWeight = Math.max(...towns.map((t) => t.properties.weight), 1e-9);
  const pointsByRank = new Map(points.map((p) => [p.properties.rank, p]));

  return (
    <figure className="m-0">
      <svg
        viewBox={`0 0 ${proj.width} ${proj.height}`}
        className="h-auto max-h-[520px] w-full rounded-lg border border-border bg-background"
        role="img"
        aria-label={`Mapa de ${plan.summary.department_name} con ${points.length} puntos de atención presencial sugeridos`}
      >
        {departments.map((d) => (
          <path
            key={d.name}
            d={proj.path(d.geometry)}
            fill={normalize(d.name) === target ? "var(--viz-track)" : "var(--viz-empty)"}
            stroke="var(--surface)"
            strokeWidth={1.5}
            vectorEffect="non-scaling-stroke"
          />
        ))}
        {/* Líneas de asignación: cada municipio va a su punto más cercano. */}
        {towns.map((t) => {
          const p = pointsByRank.get(t.properties.assigned_rank);
          if (!p) return null;
          const [x1, y1] = proj.point(...t.geometry.coordinates);
          const [x2, y2] = proj.point(...p.geometry.coordinates);
          return <line key={`l-${t.properties.divipola_code}`} x1={x1} y1={y1} x2={x2} y2={y2} stroke={pointColor(t.properties.assigned_rank)} strokeOpacity={0.45} strokeWidth={1} />;
        })}
        {towns.map((t) => {
          const [x, y] = proj.point(...t.geometry.coordinates);
          const r = 3 + 7 * Math.sqrt(t.properties.weight / maxWeight);
          return (
            <circle key={t.properties.divipola_code} cx={x} cy={y} r={r} fill={pointColor(t.properties.assigned_rank)} fillOpacity={0.35} stroke={pointColor(t.properties.assigned_rank)} strokeWidth={1}>
              <title>{`${t.properties.municipality_name}: ${t.properties.mentions} menciones de baja conectividad, ${t.properties.new_requests} solicitudes nuevas`}</title>
            </circle>
          );
        })}
        {points.map((p) => {
          const [x, y] = proj.point(...p.geometry.coordinates);
          return (
            <g key={`p-${p.properties.rank}`}>
              <circle cx={x} cy={y} r={13} fill={pointColor(p.properties.rank)} stroke="var(--surface)" strokeWidth={2.5} />
              <text x={x} y={y} textAnchor="middle" dominantBaseline="central" className="fill-white font-semibold" style={{ fontSize: 13 }}>
                {p.properties.rank}
              </text>
              <title>{`Punto ${p.properties.rank}`}</title>
            </g>
          );
        })}
      </svg>
      <figcaption className="mt-2 text-sm text-muted">
        Círculos numerados: puntos sugeridos. Círculos claros: municipios con problemas TIC; su tamaño es el peso (menciones + solicitudes nuevas) y su color, el punto que los atiende.
      </figcaption>
    </figure>
  );
}
