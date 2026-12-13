"use client";

import { useEffect, useMemo, useState } from "react";
import type { DashboardOption } from "@/types/dashboard";
import { projector, type BBox } from "./geo";
import { colombiaDepartments, type Department } from "./static-geo";

/** Ubicación real de cada ciudad (plaza principal, EPSG:4326) por código DIVIPOLA. */
const CITY_POINTS: Record<string, [number, number]> = {
  "66001": [-75.6961, 4.8133], // Pereira
  "17001": [-75.5138, 5.0703], // Manizales
  "76001": [-76.532, 3.4516], // Cali
};

/** Dónde va la etiqueta de cada ciudad para que Pereira y Manizales (a 30 km) no se tapen. */
const LABEL_SIDE: Record<string, "left" | "right"> = { "66001": "left", "17001": "right", "76001": "right" };

/** Departamentos de las tres ciudades: se tiñen para ubicar la región. */
const HOME_DEPARTMENTS = new Set(["Valle del Cauca", "Risaralda", "Caldas"]);

const COLOMBIA: BBox = [-79.1, -4.3, -66.8, 12.5];
const REGION: BBox = [-77.5, 2.85, -74.3, 5.65];

interface Props {
  cities: DashboardOption[];
  selected?: string;
  onSelect: (code: string | undefined) => void;
}

/** Mapa de ubicación: Colombia con el recuadro de la región, y la región con las tres ciudades. */
export function LocatorMap({ cities, selected, onSelect }: Props) {
  const [departments, setDepartments] = useState<Department[] | null>(null);

  useEffect(() => {
    let alive = true;
    colombiaDepartments()
      .then((list) => alive && setDepartments(list))
      .catch(() => alive && setDepartments([]));
    return () => {
      alive = false;
    };
  }, []);

  const country = useMemo(() => projector(COLOMBIA, 64, 2), []);
  const region = useMemo(() => projector(REGION, 280, 4), []);
  const countryPaths = useMemo(() => (departments ?? []).map((d) => ({ ...d, path: country.path(d.geometry) })), [departments, country]);
  const regionPaths = useMemo(() => (departments ?? []).map((d) => ({ ...d, path: region.path(d.geometry) })), [departments, region]);

  if (departments === null || departments.length === 0) return null; // sin contorno no se muestra (el resto sigue)

  const [bx0, by0] = country.point(REGION[0], REGION[3]);
  const [bx1, by1] = country.point(REGION[2], REGION[1]);
  const known = cities.filter((c) => CITY_POINTS[c.value]);
  // Colombia va como recuadro en la esquina inferior derecha de la región (zona sin ciudades).
  const insetX = region.width - country.width - 6;
  const insetY = region.height - country.height - 6;
  const [px, py] = region.point(-77.35, 3.15);

  return (
    <figure className="m-0">
      <figcaption className="text-sm font-semibold">Ubicación en Colombia</figcaption>
      <svg
        viewBox={`0 0 ${region.width} ${region.height}`}
        className="mt-2 h-auto w-full overflow-hidden rounded-lg border border-border bg-background"
        role="group"
        aria-label="Ubicación real de Pereira, Manizales y Cali en Colombia"
      >
        {regionPaths.map((d) => (
          <path key={d.name} d={d.path} fill={HOME_DEPARTMENTS.has(d.name) ? "var(--viz-track)" : "var(--viz-empty)"} stroke="var(--surface)" strokeWidth={1} vectorEffect="non-scaling-stroke" />
        ))}
        <text x={px} y={py} className="fill-muted italic" style={{ fontSize: 10 }}>
          Océano Pacífico
        </text>

        {known.map((c) => {
          const [x, y] = region.point(...CITY_POINTS[c.value]);
          const active = c.value === selected;
          const left = LABEL_SIDE[c.value] === "left";
          return (
            <g
              key={c.value}
              role="button"
              tabIndex={0}
              aria-pressed={active}
              aria-label={active ? `${c.label}: ciudad elegida. Toca para ver las tres` : `Ver ${c.label}`}
              className="cursor-pointer focus:outline-none [&:focus-visible>circle:first-child]:stroke-primary"
              onClick={() => onSelect(active ? undefined : c.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelect(active ? undefined : c.value);
                }
              }}
            >
              <circle cx={x} cy={y} r={12} fill="transparent" stroke="transparent" strokeWidth={2} />
              <circle cx={x} cy={y} r={active ? 6.5 : 5} fill={active ? "var(--primary)" : "var(--viz-data)"} stroke="var(--surface)" strokeWidth={2} />
              <text
                x={left ? x - 10 : x + 10}
                y={y + 4}
                textAnchor={left ? "end" : "start"}
                className={active ? "fill-foreground font-semibold" : "fill-foreground"}
                style={{ fontSize: 12 }}
              >
                {c.label}
              </text>
            </g>
          );
        })}

        <g transform={`translate(${insetX} ${insetY})`} aria-label="Colombia, con el recuadro de la región" role="img">
          <rect x={-3} y={-3} width={country.width + 6} height={country.height + 6} rx={4} fill="var(--surface)" stroke="var(--border)" />
          {countryPaths.map((d) => (
            <path key={d.name} d={d.path} fill={HOME_DEPARTMENTS.has(d.name) ? "var(--viz-seq-2)" : "var(--viz-empty)"} stroke="var(--surface)" strokeWidth={0.4} vectorEffect="non-scaling-stroke" />
          ))}
          <rect x={bx0} y={by0} width={bx1 - bx0} height={by1 - by0} fill="none" stroke="var(--primary)" strokeWidth={1.25} vectorEffect="non-scaling-stroke" />
        </g>
      </svg>
      <p className="mt-1 text-xs text-muted">Toca una ciudad para verla. Recuadro: Colombia.</p>
    </figure>
  );
}
