"use client";

import { useState } from "react";
import { Braces, Download, ExternalLink, FileSpreadsheet } from "lucide-react";
import { Button, buttonClasses } from "@/components/ui/Button";
import type { Dashboard, DashboardFilters, Metric } from "@/types/dashboard";

/** Una celda de CSV: los grupos protegidos se publican como «<10», nunca con su valor. */
const cell = (m: Metric) => (m.suppressed || m.value == null ? "<10" : String(m.value));
const quote = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);

function save(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function suffix(filters: DashboardFilters) {
  return [filters.municipio, filters.entidad, filters.tipo].filter(Boolean).join("-") || "todo";
}

function query(filters: DashboardFilters) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(filters)) if (v) p.set(k, v);
  return p.size ? `?${p}` : "";
}

/** Datos abiertos (Ley 1712 de 2014): las mismas cifras agregadas del tablero, para descargar y reutilizar. */
export function OpenData({ data, filters, apiUrl }: { data: Dashboard; filters: DashboardFilters; apiUrl: string | null }) {
  const [geoState, setGeoState] = useState<"idle" | "pending" | "error">("idle");

  const downloadCsv = () => {
    const header = ["municipio", "codigo_comuna", "comuna", "personas_apoyadas", "dinero_entregado_cop", "comerciantes_registrados", "registrados_sin_apoyo"];
    const lines = data.comunas.map((c) =>
      [c.municipalityName, c.code, c.name, cell(c.peopleSupported), cell(c.amount), cell(c.registered), cell(c.registeredWithoutSupport)]
        .map(quote)
        .join(","),
    );
    // BOM para que Excel lea bien las tildes.
    save(new Blob(["﻿" + [header.join(","), ...lines].join("\r\n")], { type: "text/csv;charset=utf-8" }), `empatia-comunas-${suffix(filters)}.csv`);
  };

  const downloadGeoJson = async () => {
    setGeoState("pending");
    try {
      const { repo } = await import("@/lib/data");
      const map = await repo.getDashboardMap(filters);
      const geojson = {
        type: "FeatureCollection",
        features: map.features.map(({ geometry, ...p }) => ({
          type: "Feature",
          geometry,
          properties: {
            comuna: p.name,
            municipio: p.municipalityName,
            codigo_municipio: p.municipalityCode,
            personas_apoyadas: p.peopleSupported ?? "<10",
            dinero_entregado_cop: p.amount ?? "<10",
            comerciantes_registrados: p.registered ?? "<10",
            registrados_sin_apoyo: p.registeredWithoutSupport ?? "<10",
          },
        })),
      };
      save(new Blob([JSON.stringify(geojson)], { type: "application/geo+json" }), `empatia-comunas-${suffix(filters)}.geojson`);
      setGeoState("idle");
    } catch {
      setGeoState("error");
    }
  };

  return (
    <section aria-labelledby="t-abiertos" className="rounded-2xl border border-border bg-surface p-4 sm:p-6">
      <h2 id="t-abiertos" className="font-serif text-xl font-semibold">Datos abiertos</h2>
      <p className="mt-1 max-w-3xl text-muted">
        Descarga las mismas cifras de este tablero, con los filtros que elegiste, para revisarlas o reutilizarlas. Son agregados por
        comuna sin nombres ni cédulas, en línea con la Ley 1712 de 2014 de transparencia.
      </p>
      <div className="mt-4 flex flex-wrap gap-3">
        <Button variant="secondary" onClick={downloadCsv} icon={<FileSpreadsheet aria-hidden className="size-5" />}>
          Descargar datos abiertos (CSV)
        </Button>
        <Button
          variant="secondary"
          onClick={downloadGeoJson}
          pending={geoState === "pending"}
          pendingLabel="Preparando…"
          icon={<Download aria-hidden className="size-5" />}
        >
          Descargar mapa (GeoJSON)
        </Button>
        {apiUrl && (
          <>
            <a className={buttonClasses("quiet")} href={`${apiUrl}/api/v1/tablero${query(filters)}`} target="_blank" rel="noreferrer">
              <Braces aria-hidden className="size-5" />
              <span>API pública (JSON)</span>
              <ExternalLink aria-hidden className="size-4" />
            </a>
            <a className={buttonClasses("quiet")} href={`${apiUrl}/docs`} target="_blank" rel="noreferrer">
              <span>Documentación de la API</span>
              <ExternalLink aria-hidden className="size-4" />
            </a>
          </>
        )}
      </div>
      {geoState === "error" && <p role="alert" className="mt-3 text-sm text-danger">No pudimos preparar el GeoJSON. Intenta de nuevo.</p>}
    </section>
  );
}
