"use client";

import dynamic from "next/dynamic";
import { useState, type ReactNode } from "react";
import { Map as MapIcon, Table2 } from "lucide-react";
import { Notice } from "@/components/ui/Notice";
import type { ComunaRow, DashboardFilters, DashboardOption, Metric } from "@/types/dashboard";
import { MEASURES, type Measure } from "./measure";
import { MeasureToggle } from "./MeasureToggle";
import { colombiaDepartments, comunaShapes } from "./static-geo";

// El mapa (código y polígonos) se descarga solo cuando alguien abre la pestaña «Mapa».
const loadMap = () => import("./ComunaMap");
const ComunaMap = dynamic(loadMap, {
  ssr: false,
  loading: () => <Notice tone="loading" title="Cargando el mapa de comunas…" />,
});

type View = "mapa" | "tabla";

/** En pantallas anchas el mapa abre de una vez; en celular empieza en la tabla (más liviana). */
const MAP_FIRST = "(min-width: 768px)";
const mapFirst = () => typeof window !== "undefined" && window.matchMedia(MAP_FIRST).matches;

/**
 * Si el mapa va a abrir de una vez, pide su código y sus límites mientras llegan las cifras del tablero
 * (en paralelo, no después). En celular no descarga nada hasta que se toca «Mapa».
 */
export function preloadMap() {
  if (!mapFirst()) return;
  void loadMap();
  void comunaShapes().catch(() => undefined);
  void colombiaDepartments().catch(() => undefined);
}

interface Props {
  comunas: ComunaRow[];
  filters: DashboardFilters;
  measure: Measure;
  onMeasureChange: (m: Measure) => void;
  cities: DashboardOption[];
  onSelectCity: (code: string | undefined) => void;
  onSelectComuna: (id: string | undefined) => void;
}

/** «Dónde llegan los apoyos»: mapa coroplético por comuna y su tabla equivalente, con el selector personas/dinero al lado. */
export function ComunaSection({ comunas, filters, measure, onMeasureChange, cities, onSelectCity, onSelectComuna }: Props) {
  const [view, setView] = useState<View>(() => (mapFirst() ? "mapa" : "tabla"));

  return (
    <section aria-labelledby="t-comunas" className="rounded-2xl border border-border bg-surface p-4 sm:p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="t-comunas" className="font-serif text-2xl font-semibold">Dónde llegan los apoyos</h2>
          <p className="text-muted">
            {MEASURES[measure].label} por comuna · toca una comuna para filtrar
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <MeasureToggle value={measure} onChange={onMeasureChange} />
          <div role="tablist" aria-label="Ver por comuna como" className="inline-flex rounded-lg border border-border bg-background p-1">
            <Tab id="mapa" current={view} onSelect={setView} icon={<MapIcon aria-hidden className="size-5" />}>
              Mapa
            </Tab>
            <Tab id="tabla" current={view} onSelect={setView} icon={<Table2 aria-hidden className="size-5" />}>
              Tabla
            </Tab>
          </div>
        </div>
      </div>

      <div id={`panel-${view}`} role="tabpanel" aria-labelledby={`tab-${view}`} className="mt-5">
        {view === "mapa" ? (
          <ComunaMap
            comunas={comunas}
            filters={filters}
            measure={measure}
            cities={cities}
            onSelectCity={onSelectCity}
            onSelectComuna={onSelectComuna}
          />
        ) : (
          <ComunaTable comunas={comunas} measure={measure} selected={filters.comuna} onSelect={onSelectComuna} />
        )}
      </div>
    </section>
  );
}

function Tab({ id, current, onSelect, icon, children }: { id: View; current: View; onSelect: (v: View) => void; icon: ReactNode; children: string }) {
  const selected = id === current;
  return (
    <button
      type="button"
      role="tab"
      id={`tab-${id}`}
      aria-selected={selected}
      aria-controls={`panel-${id}`}
      onClick={() => onSelect(id)}
      className={`inline-flex min-h-touch items-center gap-2 rounded-md px-4 font-semibold transition-colors ${
        selected ? "bg-primary text-white" : "text-primary hover:bg-divider"
      }`}
    >
      {icon}
      {children}
    </button>
  );
}

const sortValue = (m: Metric) => (m.suppressed || m.value == null ? -1 : m.value);

interface TableProps {
  comunas: ComunaRow[];
  measure: Measure;
  selected?: string;
  onSelect: (id: string | undefined) => void;
}

function ComunaTable({ comunas, measure, selected, onSelect }: TableProps) {
  if (comunas.length === 0) return <Notice title="No hay comunas para mostrar con estos filtros" />;
  const multi = new Set(comunas.map((c) => c.municipalityCode)).size > 1;
  const rows = [...comunas].sort(
    (a, b) => sortValue(measure === "people" ? b.peopleSupported : b.amount) - sortValue(measure === "people" ? a.peopleSupported : a.amount),
  );
  return (
    <div className="max-h-[32rem] overflow-auto rounded-xl border border-border">
      <table className="w-full text-left text-sm">
        <caption className="sr-only">
          Personas apoyadas, dinero entregado y comerciantes registrados por comuna, ordenado por {MEASURES[measure].label.toLowerCase()}
        </caption>
        <thead className="sticky top-0 border-b border-border bg-surface text-muted">
          <tr>
            <th scope="col" className="p-3 font-semibold">Comuna</th>
            {multi && <th scope="col" className="p-3 font-semibold">Ciudad</th>}
            <th scope="col" className="p-3 text-right font-semibold">Personas apoyadas</th>
            <th scope="col" className="p-3 text-right font-semibold">Dinero entregado</th>
            <th scope="col" className="p-3 text-right font-semibold">Registrados</th>
            <th scope="col" className="p-3 text-right font-semibold">Aún sin apoyo</th>
          </tr>
        </thead>
        <tbody className="tabular divide-y divide-divider whitespace-nowrap">
          {rows.map((c) => (
            <tr key={c.id} aria-current={c.id === selected || undefined} className={c.id === selected ? "bg-viz-track" : ""}>
              <th scope="row" className="p-1 font-sans font-normal">
                <button
                  type="button"
                  className="min-h-touch rounded-md px-2 text-left text-primary underline-offset-4 hover:underline"
                  onClick={() => onSelect(c.id === selected ? undefined : c.id)}
                  aria-label={c.id === selected ? `${c.name}: comuna elegida. Ver toda la ciudad` : `Filtrar por ${c.name}`}
                >
                  {c.name}
                </button>
              </th>
              {multi && <td className="p-3 font-sans text-muted">{c.municipalityName}</td>}
              <td className="p-3 text-right">{c.peopleSupported.display}</td>
              <td className="p-3 text-right">{c.amount.display}</td>
              <td className="p-3 text-right">{c.registered.display}</td>
              <td className="p-3 text-right">{c.registeredWithoutSupport.display}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
