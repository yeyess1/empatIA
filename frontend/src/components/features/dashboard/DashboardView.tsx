"use client";

import { useEffect, useRef, useState } from "react";
import { Info, RotateCw, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Field, Select } from "@/components/ui/Field";
import { Notice } from "@/components/ui/Notice";
import type { Dashboard, DashboardFilters, DashboardOption } from "@/types/dashboard";
import { ComunaSection, preloadMap } from "./ComunaSection";
import { DashboardBody } from "./DashboardBody";
import { MEASURES, type Measure } from "./measure";
import { OpenData } from "./OpenData";

type Load = { status: "loading" } | { status: "error" } | { status: "ready"; data: Dashboard; key: string };

const DEFAULT_FILTERS: DashboardFilters = { municipio: "66001" }; // Pereira, la ciudad de la demo

// Con la API real, el tablero enlaza su JSON público; en modo mock no hay API que enlazar.
const API_URL = process.env.NEXT_PUBLIC_DATA_SOURCE === "api" ? (process.env.NEXT_PUBLIC_API_URL ?? "").replace(/\/$/, "") || null : null;

/** Lee los filtros del enlace (?municipio=66001&comuna=…&entidad=…&tipo=…&ver=dinero) para poder compartir la vista. */
function fromUrl(): { filters: DashboardFilters; measure: Measure } {
  if (typeof window === "undefined") return { filters: DEFAULT_FILTERS, measure: "people" };
  const p = new URLSearchParams(window.location.search);
  const municipio = p.get("municipio");
  return {
    filters: {
      municipio: municipio === "todas" ? undefined : (municipio ?? DEFAULT_FILTERS.municipio),
      comuna: p.get("comuna") ?? undefined,
      entidad: p.get("entidad") ?? undefined,
      tipo: p.get("tipo") ?? undefined,
    },
    measure: p.get("ver") === "dinero" ? "amount" : "people",
  };
}

function toUrl(filters: DashboardFilters, measure: Measure) {
  const p = new URLSearchParams({ municipio: filters.municipio ?? "todas" });
  if (filters.comuna) p.set("comuna", filters.comuna);
  if (filters.entidad) p.set("entidad", filters.entidad);
  if (filters.tipo) p.set("tipo", filters.tipo);
  if (measure === "amount") p.set("ver", "dinero");
  window.history.replaceState(null, "", `${window.location.pathname}?${p}`);
}

const keyOf = (f: DashboardFilters) => `${f.municipio ?? ""}|${f.comuna ?? ""}|${f.entidad ?? ""}|${f.tipo ?? ""}`;

/** Módulo 4 · Tablero público: resumen en texto primero, filtros y cifras agregadas por comuna. */
export function DashboardView() {
  const [initial] = useState(fromUrl);
  const [filters, setFilters] = useState<DashboardFilters>(initial.filters);
  const [measure, setMeasure] = useState<Measure>(initial.measure);
  // Al cambiar «Personas / Dinero» se ve el efecto donde más cambia: «Dónde llegan los apoyos».
  const chooseMeasure = (m: Measure) => {
    setMeasure(m);
    requestAnimationFrame(() => {
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      document.getElementById("donde-llegan")?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    });
  };
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  // Nombres ya vistos de entidades y ciudades, para explicar por qué se quita un filtro.
  const names = useRef(new Map<string, string>());
  const key = keyOf(filters);

  useEffect(() => {
    let active = true;
    import("@/lib/data")
      .then(({ repo }) => repo.getDashboard(filters))
      .then((data) => {
        if (!active) return;
        for (const o of [...data.options.entities, ...data.options.municipalities]) names.current.set(o.value, o.label);
        // Relación entidad ↔ ciudad: si la entidad elegida no opera en la ciudad/comuna, se quita el filtro.
        const entityGone = filters.entidad && !data.options.entities.some((e) => e.value === filters.entidad);
        // Una comuna solo vale dentro de su ciudad (y solo si la API ofrece comunas).
        const comunaGone = filters.comuna && !data.options.comunas.some((c) => c.value === filters.comuna);
        if (entityGone || comunaGone) {
          if (entityGone) {
            const who = data.filterLabels.entidad ?? names.current.get(filters.entidad!) ?? "La entidad elegida";
            const where = data.filterLabels.comuna ?? data.filterLabels.municipio ?? "esta zona";
            setNotice(`${who} no entrega apoyos en ${where}. Quitamos ese filtro de entidad.`);
          }
          setFilters((f) => ({ ...f, entidad: entityGone ? undefined : f.entidad, comuna: comunaGone ? undefined : f.comuna }));
          return; // se vuelve a pedir con los filtros corregidos
        }
        setLoad({ status: "ready", data, key });
      })
      .catch(() => active && setLoad({ status: "error" }));
    return () => {
      active = false;
    };
  }, [filters, key, attempt]);

  // En pantallas anchas, el código y los límites del mapa se piden junto con las cifras.
  useEffect(preloadMap, []);

  // El enlace siempre refleja la vista, para poder compartirla.
  useEffect(() => toUrl(filters, measure), [filters, measure]);

  const change = (patch: DashboardFilters) => {
    setNotice(null);
    setFilters((f) => ({ ...f, ...patch }));
  };
  const changeCity = (municipio: string | undefined) => change({ municipio, comuna: undefined });

  if (load.status === "error") {
    return (
      <Notice
        tone="error"
        title="No pudimos cargar el tablero"
        action={
          <Button
            variant="secondary"
            onClick={() => {
              setLoad({ status: "loading" });
              setAttempt((n) => n + 1);
            }}
            icon={<RotateCw aria-hidden className="size-5" />}
          >
            Intentar de nuevo
          </Button>
        }
      />
    );
  }
  if (load.status === "loading") return <Notice tone="loading" title="Cargando las cifras…" />;

  const { data } = load;
  const refreshing = load.key !== key;
  const filtered = filters.entidad || filters.tipo || filters.comuna || filters.municipio !== DEFAULT_FILTERS.municipio;

  return (
    <div className="flex flex-col gap-6">
      {/* Versión liviana: el resumen en texto va antes que cualquier gráfico. */}
      <p className="max-w-4xl font-serif text-xl leading-snug sm:text-2xl" aria-live="polite">{data.summary}</p>

      <div className="grid items-end gap-3 rounded-2xl border border-border bg-surface p-4 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_1fr_auto]">
        <Filter id="f-municipio" label="Ciudad" value={filters.municipio} options={data.options.municipalities} all="Las tres ciudades" onChange={changeCity} />
        <Filter
          id="f-comuna"
          label="Comuna"
          value={filters.comuna}
          options={data.options.comunas}
          all={filters.municipio ? "Toda la ciudad" : "Elige una ciudad"}
          disabled={!filters.municipio || data.options.comunas.length === 0}
          onChange={(v) => change({ comuna: v })}
        />
        <Filter id="f-entidad" label="Entidad" value={filters.entidad} options={data.options.entities} all="Todas las entidades" onChange={(v) => change({ entidad: v })} />
        <Filter id="f-tipo" label="Tipo de apoyo" value={filters.tipo} options={data.options.supportTypes} all="Todos los apoyos" onChange={(v) => change({ tipo: v })} />
        <MeasureToggle value={measure} onChange={chooseMeasure} />
        {notice && (
          <p role="status" className="flex items-start gap-2 rounded-lg bg-viz-track px-3 py-2 text-sm sm:col-span-2 lg:col-span-5">
            <Info aria-hidden className="mt-0.5 size-4 shrink-0 text-primary" />
            {notice}
          </p>
        )}
        {filtered && (
          <Button
            variant="quiet"
            className="justify-self-start sm:col-span-2 lg:col-span-5"
            onClick={() => change({ municipio: DEFAULT_FILTERS.municipio, comuna: undefined, entidad: undefined, tipo: undefined })}
            icon={<X aria-hidden className="size-5" />}
          >
            Quitar filtros
          </Button>
        )}
      </div>

      <div className={`flex flex-col gap-6 transition-opacity ${refreshing ? "opacity-60" : ""}`} aria-busy={refreshing}>
        <DashboardBody data={data} measure={measure}>
          <ComunaSection
            comunas={data.comunas}
            filters={filters}
            measure={measure}
            cities={data.options.municipalities}
            onSelectCity={changeCity}
            onSelectComuna={(comuna) => change({ comuna })}
          />
        </DashboardBody>
        <OpenData data={data} filters={filters} apiUrl={API_URL} />
      </div>

      <div className="flex flex-col gap-1 text-sm text-muted">
        <p>{data.privacyNote}</p>
        <p>
          Las cifras de esta demostración salen de datos sintéticos. Los límites de las comunas son los oficiales de cada alcaldía.
        </p>
      </div>
    </div>
  );
}

interface FilterProps {
  id: string;
  label: string;
  value?: string;
  options: DashboardOption[];
  all: string;
  disabled?: boolean;
  onChange: (value: string | undefined) => void;
}

function Filter({ id, label, value, options, all, disabled, onChange }: FilterProps) {
  return (
    <Field id={id} label={label}>
      <Select id={id} value={value ?? ""} disabled={disabled} onChange={(e) => onChange(e.target.value || undefined)}>
        <option value="">{all}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </Select>
    </Field>
  );
}

/** «Ver cifras en»: personas o dinero. Cambia el color del mapa y el largo de las barras. */
function MeasureToggle({ value, onChange }: { value: Measure; onChange: (m: Measure) => void }) {
  return (
    <fieldset className="flex flex-col gap-1">
      <legend className="mb-1 font-semibold">Ver cifras en</legend>
      <div className="inline-flex gap-1 rounded-lg border border-field bg-surface p-0.5">
        {(Object.keys(MEASURES) as Measure[]).map((m) => (
          <label
            key={m}
            className={`inline-flex min-h-touch cursor-pointer items-center rounded-md px-4 font-semibold transition-colors has-[:focus-visible]:outline has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-primary ${
              value === m ? "bg-primary text-white" : "text-primary hover:bg-divider"
            }`}
          >
            <input type="radio" name="medida" value={m} checked={value === m} onChange={() => onChange(m)} className="sr-only" />
            {MEASURES[m].option}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
