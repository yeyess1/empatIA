"use client";

import { useEffect, useMemo, useState, type PointerEvent } from "react";
import { RotateCw } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { formatNumber } from "@/lib/format";
import type { ComunaFeature, ComunaGeometry, ComunaRow, DashboardFilters, DashboardOption, Metric } from "@/types/dashboard";
import { bboxOf, classesOf, classOf, project, rangesOf, seqColor, type Classes } from "./geo";
import { LocatorMap } from "./LocatorMap";
import { compactMoney, formatMeasure, MEASURES, type Measure } from "./measure";
import { comunaShapes } from "./static-geo";

type Shapes = Map<string, ComunaGeometry> | "loading" | "error";

/** Orden fijo de las ciudades: el color y la posición siguen a la ciudad, no a su tamaño. */
const CITY_ORDER = ["66001", "17001", "76001"];

interface Active {
  id: string;
  /** Posición del puntero como fracción del mapa (0 a 1). Sin ella, el tooltip va al centro de la comuna. */
  fx?: number;
  fy?: number;
}

const valueOf = (f: ComunaFeature, m: Measure) => (m === "people" ? f.peopleSupported : f.amount);
const visible = (m: Metric) => (m.suppressed ? null : m.value);

/** Une las cifras de una comuna (las mismas del tablero y de la tabla) con su polígono oficial. */
function toFeature(c: ComunaRow, geometry: ComunaGeometry): ComunaFeature {
  const people = visible(c.peopleSupported);
  return {
    id: c.id,
    name: c.name,
    municipalityCode: c.municipalityCode,
    municipalityName: c.municipalityName,
    geometry,
    peopleSupported: people,
    amount: people == null ? null : visible(c.amount), // con menos de 10 personas, el monto también se protege
    registered: visible(c.registered),
    registeredWithoutSupport: visible(c.registeredWithoutSupport),
    label:
      people == null
        ? `${c.name}: menos de 10 personas apoyadas`
        : `${c.name}: ${c.peopleSupported.display} personas apoyadas con ${c.amount.display}`,
  };
}

interface Props {
  /** Cifras por comuna que ya trajo el tablero: el mapa no hace otra llamada a la API. */
  comunas: ComunaRow[];
  filters: DashboardFilters;
  measure: Measure;
  cities: DashboardOption[];
  onSelectCity: (code: string | undefined) => void;
  onSelectComuna: (id: string | undefined) => void;
}

/** Mapa coroplético por comuna (Módulo 4). Se monta solo al abrir la pestaña «Mapa». */
export default function ComunaMap({ comunas, filters, measure, cities: cityOptions, onSelectCity, onSelectComuna }: Props) {
  const [shapes, setShapes] = useState<Shapes>("loading");
  const [attempt, setAttempt] = useState(0);
  const [active, setActive] = useState<Active | null>(null);

  // Los límites (archivo estático) se piden una vez por visita; al filtrar solo cambian las cifras.
  useEffect(() => {
    let alive = true;
    comunaShapes()
      .then((s) => alive && setShapes(s))
      .catch(() => alive && setShapes("error"));
    return () => {
      alive = false;
    };
  }, [attempt]);

  const features = useMemo(
    () =>
      shapes instanceof Map
        ? comunas.flatMap((c) => {
            const g = shapes.get(c.id);
            return g ? [toFeature(c, g)] : [];
          })
        : [],
    [shapes, comunas],
  );
  const classes = useMemo(
    () => classesOf(features.map((f) => valueOf(f, measure)).filter((v): v is number => v != null)),
    [features, measure],
  );
  const cities = useMemo(() => {
    const byCity = new Map<string, ComunaFeature[]>();
    for (const f of features) byCity.set(f.municipalityCode, [...(byCity.get(f.municipalityCode) ?? []), f]);
    const rank = (code: string) => (CITY_ORDER.includes(code) ? CITY_ORDER.indexOf(code) : 99);
    return [...byCity.entries()]
      .sort((a, b) => rank(a[0]) - rank(b[0]))
      .map(([code, list]) => {
        const [w, s, e, n] = bboxOf(list);
        const ratio = ((e - w) * Math.cos((((s + n) / 2) * Math.PI) / 180)) / Math.max(n - s, 1e-9);
        return { code, list, tall: ratio < 1 };
      });
  }, [features]);

  if (shapes === "error") {
    return (
      <Notice
        tone="error"
        title="No pudimos cargar el mapa"
        action={
          <Button variant="secondary" onClick={() => { setShapes("loading"); setAttempt((n) => n + 1); }} icon={<RotateCw aria-hidden className="size-5" />}>
            Intentar de nuevo
          </Button>
        }
      >
        La tabla por comuna sigue disponible en la otra pestaña.
      </Notice>
    );
  }
  if (shapes === "loading") return <Notice tone="loading" title="Cargando el mapa de comunas…" />;
  if (features.length === 0) return <Notice title="No hay comunas para mostrar con estos filtros" />;

  const values = features.map((f) => valueOf(f, measure)).filter((v): v is number => v != null);
  const multi = cities.length > 1;
  const top = [...features]
    .filter((f) => valueOf(f, measure) != null)
    .sort((a, b) => (valueOf(b, measure) ?? 0) - (valueOf(a, measure) ?? 0))
    .slice(0, 5);
  const protectedCount = features.length - values.length;

  const mapOf = (c: (typeof cities)[number]) => (
    <CityMap
      key={c.code}
      city={c.list[0].municipalityName}
      features={c.list}
      measure={measure}
      classes={classes}
      showTitle={multi}
      active={active}
      onActive={setActive}
      selected={filters.comuna}
      onSelect={onSelectComuna}
    />
  );
  const wide = cities.filter((c) => !c.tall);
  const tall = cities.filter((c) => c.tall);

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_17rem]">
      <div className="flex flex-col gap-5">
        {!multi ? (
          cities.map(mapOf)
        ) : wide.length > 0 && tall.length > 0 ? (
          // Las ciudades anchas (Pereira, Manizales) van apiladas y la alargada (Cali) al lado: el mapa ocupa menos alto.
          <div className="grid items-start gap-4 sm:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <div className="flex flex-col gap-4">{wide.map(mapOf)}</div>
            <div className="mx-auto flex w-full max-w-xs flex-col gap-4 sm:max-w-none">{tall.map(mapOf)}</div>
          </div>
        ) : (
          <div className="grid items-start gap-4 sm:grid-cols-3">{cities.map(mapOf)}</div>
        )}
        <Legend measure={measure} classes={classes} />
      </div>

      <aside className="flex flex-col gap-5" aria-label="Ubicación y comunas destacadas">
        <LocatorMap cities={cityOptions} selected={filters.municipio} onSelect={onSelectCity} />
        {top.length > 0 && (
          <div>
            <h3 className="text-sm font-semibold">Comunas con más {measure === "people" ? "personas apoyadas" : "dinero entregado"}</h3>
            <ol className="mt-2 flex flex-col">
              {top.map((f, i) => (
                <li key={f.id}>
                  <button
                    type="button"
                    className="flex min-h-touch w-full items-center gap-3 rounded-md px-2 text-left hover:bg-divider"
                    onPointerEnter={() => setActive({ id: f.id })}
                    onPointerLeave={() => setActive(null)}
                    onFocus={() => setActive({ id: f.id })}
                    onBlur={() => setActive(null)}
                    onClick={() => onSelectComuna(f.id)}
                    aria-label={`${f.label}. Toca para filtrar por esta comuna`}
                  >
                    <span className="tabular w-4 text-sm text-muted">{i + 1}</span>
                    <span className="flex-1 leading-tight">
                      {f.name}
                      {multi && <span className="block text-xs text-muted">{f.municipalityName}</span>}
                    </span>
                    <span className="tabular text-sm">{formatMeasure(measure, valueOf(f, measure) ?? 0)}</span>
                  </button>
                </li>
              ))}
            </ol>
          </div>
        )}
        {protectedCount > 0 && (
          <p className="text-sm text-muted">
            {protectedCount === 1 ? "1 comuna tiene" : `${protectedCount} comunas tienen`} menos de 10 personas apoyadas: su cifra
            se protege y se pinta en gris.
          </p>
        )}
      </aside>
    </div>
  );
}

interface CityMapProps {
  city: string;
  features: ComunaFeature[];
  measure: Measure;
  classes: Classes;
  showTitle: boolean;
  active: Active | null;
  onActive: (active: Active | null) => void;
  /** Comuna del filtro: borde marcado permanente. */
  selected?: string;
  onSelect: (id: string | undefined) => void;
}

function CityMap({ city, features, measure, classes, showTitle, active, onActive, selected, onSelect }: CityMapProps) {
  const { width, height, shapes } = useMemo(() => project(features, showTitle ? 420 : 720), [features, showTitle]);
  const byId = useMemo(() => new Map(features.map((f) => [f.id, f])), [features]);
  const currentShape = active ? shapes.find((s) => s.id === active.id) : undefined;
  const selectedShape = selected ? shapes.find((s) => s.id === selected) : undefined;

  const fromPointer = (id: string, e: PointerEvent<SVGPathElement>): Active => {
    const box = e.currentTarget.ownerSVGElement?.getBoundingClientRect();
    if (!box || box.width === 0) return { id };
    return { id, fx: (e.clientX - box.left) / box.width, fy: (e.clientY - box.top) / box.height };
  };

  // Sin puntero (teclado o lista de comunas), el tooltip va al centro de la comuna.
  const fx = currentShape ? (active?.fx ?? currentShape.cx / width) : 0;
  const fy = currentShape ? (active?.fy ?? currentShape.cy / height) : 0;

  return (
    <figure className="m-0">
      {showTitle && <figcaption className="mb-1 font-serif text-lg font-semibold">{city}</figcaption>}
      {/* Alto máximo de 34rem (Cali es alargada): se limita el ancho para no dejar franjas vacías. */}
      <div className="relative mx-auto" style={showTitle ? undefined : { maxWidth: `calc(34rem * ${(width / height).toFixed(3)})` }}>
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-auto w-full"
          role="group"
          aria-label={`Mapa de las comunas de ${city}`}
        >
          {shapes.map((s) => {
            const f = byId.get(s.id)!;
            return (
              <path
                key={s.id}
                d={s.path}
                fill={seqColor(classOf(valueOf(f, measure), classes))}
                stroke="var(--surface)"
                strokeWidth={1}
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
                tabIndex={0}
                role="button"
                aria-pressed={s.id === selected}
                aria-label={`${f.label}. ${s.id === selected ? "Comuna elegida: toca para ver toda la ciudad" : "Toca para filtrar por esta comuna"}`}
                className="cursor-pointer transition-[filter] hover:brightness-110 focus:outline-none"
                onClick={() => onSelect(s.id === selected ? undefined : s.id)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelect(s.id === selected ? undefined : s.id);
                  }
                }}
                onPointerMove={(e) => onActive(fromPointer(s.id, e))}
                onPointerLeave={() => onActive(null)}
                onFocus={() => onActive({ id: s.id })}
                onBlur={() => onActive(null)}
              />
            );
          })}
          {selectedShape && (
            <path
              d={selectedShape.path}
              fill="none"
              stroke="var(--foreground)"
              strokeWidth={3.5}
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
              pointerEvents="none"
            />
          )}
          {currentShape && (
            <path
              d={currentShape.path}
              fill="none"
              stroke="var(--foreground)"
              strokeWidth={2.5}
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
              pointerEvents="none"
            />
          )}
        </svg>
        {currentShape && <Tooltip feature={byId.get(currentShape.id)!} measure={measure} fx={fx} fy={fy} />}
      </div>
    </figure>
  );
}

function Tooltip({ feature: f, measure, fx, fy }: { feature: ComunaFeature; measure: Measure; fx: number; fy: number }) {
  const value = valueOf(f, measure);
  // Cerca de los bordes, el tooltip se ancla hacia adentro para no salirse del mapa.
  const shift = fx < 0.25 ? "0%" : fx > 0.75 ? "-100%" : "-50%";
  const rows: [string, string][] = [
    ["Personas apoyadas", f.peopleSupported == null ? "<10" : formatNumber(f.peopleSupported)],
    ["Dinero entregado", f.amount == null ? "<10 personas" : compactMoney(f.amount)],
    ["Comerciantes registrados", f.registered == null ? "<10" : formatNumber(f.registered)],
    ["Aún sin apoyo", f.registeredWithoutSupport == null ? "<10" : formatNumber(f.registeredWithoutSupport)],
  ];
  return (
    <div
      role="presentation"
      className="pointer-events-none absolute z-10 w-64 rounded-lg border border-border bg-surface p-3 text-sm shadow-lg"
      style={{ left: `${fx * 100}%`, top: `${fy * 100}%`, transform: `translate(${shift}, calc(-100% - 12px))` }}
    >
      <p className="text-xl font-semibold leading-tight">{value == null ? "<10" : formatMeasure(measure, value)}</p>
      <p className="text-muted">{value == null ? "cifra protegida" : MEASURES[measure].label.toLowerCase()}</p>
      <p className="mt-2 font-semibold">
        {f.name} <span className="font-normal text-muted">· {f.municipalityName}</span>
      </p>
      <dl className="mt-1 grid grid-cols-[1fr_auto] gap-x-3 text-xs">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-muted">{k}</dt>
            <dd className="tabular text-right">{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function Legend({ measure, classes }: { measure: Measure; classes: Classes }) {
  const fmt = (v: number) => formatMeasure(measure, v);
  const items = rangesOf(classes).map(([lo, hi, step]) => ({
    color: seqColor(step),
    text: lo === hi ? fmt(lo) : `${fmt(lo)} – ${fmt(hi)}`,
  }));
  return (
    <div>
      <h3 className="text-sm font-semibold">{MEASURES[measure].label} por comuna</h3>
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1.5 text-sm">
        {items.map((it) => (
          <li key={it.text} className="flex items-center gap-2">
            <span aria-hidden className="h-3.5 w-6 rounded-sm" style={{ background: it.color }} />
            <span className="tabular">{it.text}</span>
          </li>
        ))}
        <li className="flex items-center gap-2">
          <span aria-hidden className="h-3.5 w-6 rounded-sm border border-border" style={{ background: "var(--viz-empty)" }} />
          <span>Menos de 10 personas (protegido)</span>
        </li>
      </ul>
    </div>
  );
}
