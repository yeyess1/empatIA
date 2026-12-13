"use client";

import { useEffect, useState } from "react";
import { RotateCw } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Field, Select } from "@/components/ui/Field";
import { Notice } from "@/components/ui/Notice";
import type { Dashboard, DashboardFilters, DashboardOption } from "@/types/dashboard";
import { DashboardBody } from "./DashboardBody";

type Load = { status: "loading" } | { status: "error" } | { status: "ready"; data: Dashboard };

/** Módulo 4 · Tablero público: resumen en texto primero, filtros y cifras agregadas por comuna. */
export function DashboardView() {
  const [filters, setFilters] = useState<DashboardFilters>({ municipio: "66001" }); // Pereira, la ciudad de la demo
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    import("@/lib/data")
      .then(({ repo }) => repo.getDashboard(filters))
      .then((data) => active && setLoad({ status: "ready", data }))
      .catch(() => active && setLoad({ status: "error" }));
    return () => {
      active = false;
    };
  }, [filters, attempt]);

  const change = (patch: DashboardFilters) => {
    setLoad((current) => (current.status === "ready" ? current : { status: "loading" }));
    setFilters((f) => ({ ...f, ...patch }));
  };

  if (load.status === "error") {
    return (
      <Notice
        tone="error"
        title="No pudimos cargar el tablero"
        action={<Button variant="secondary" onClick={() => { setLoad({ status: "loading" }); setAttempt((n) => n + 1); }} icon={<RotateCw aria-hidden className="size-5" />}>Intentar de nuevo</Button>}
      />
    );
  }
  if (load.status === "loading") return <Notice tone="loading" title="Cargando las cifras…" />;

  const { data } = load;
  return (
    <div className="flex flex-col gap-6">
      <p className="rounded-xl border border-border bg-surface p-4 text-lg font-semibold" aria-live="polite">{data.summary}</p>
      <div className="grid grid-cols-1 gap-3">
        <Filter id="f-municipio" label="Ciudad" value={filters.municipio} options={data.options.municipalities} all="Todas" onChange={(v) => change({ municipio: v })} />
        <Filter id="f-entidad" label="Entidad" value={filters.entidad} options={data.options.entities} all="Todas las entidades" onChange={(v) => change({ entidad: v })} />
        <Filter id="f-tipo" label="Tipo de apoyo" value={filters.tipo} options={data.options.supportTypes} all="Todos los apoyos" onChange={(v) => change({ tipo: v })} />
      </div>
      <DashboardBody data={data} />
      <p className="text-sm text-muted">{data.privacyNote}</p>
    </div>
  );
}

interface FilterProps {
  id: string;
  label: string;
  value?: string;
  options: DashboardOption[];
  all: string;
  onChange: (value: string | undefined) => void;
}

function Filter({ id, label, value, options, all, onChange }: FilterProps) {
  return (
    <Field id={id} label={label}>
      <Select id={id} value={value ?? ""} onChange={(e) => onChange(e.target.value || undefined)}>
        <option value="">{all}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </Select>
    </Field>
  );
}
