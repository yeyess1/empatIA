"use client";

import { useId, useState } from "react";
import { ChevronDown } from "lucide-react";
import type { KpiKind } from "@/types/entity";
import { LazyPanel } from "./LazyPanel";

/** Cifra de Inicio que se despliega con su detalle (por tipo, por programa…). */
export function KpiCard({ kind, value, label }: { kind: KpiKind; value: string; label: string }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  return (
    <div className="rounded-xl border border-border bg-surface">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-start gap-3 rounded-xl p-4 text-left hover:bg-divider/50"
      >
        <span className="flex-1">
          <span className="tabular block text-3xl">{value}</span>
          <span className="block text-sm text-muted">{label}</span>
        </span>
        <span className="inline-flex min-h-touch items-center gap-1 text-sm font-semibold text-primary">
          {open ? "Ocultar" : "Detalle"}
          <ChevronDown aria-hidden className={`size-4 transition-transform motion-reduce:transition-none ${open ? "rotate-180" : ""}`} />
        </span>
      </button>
      {open && (
        <div id={panelId} className="border-t border-divider px-4 pb-3">
          <LazyPanel load={(repo) => repo.getKpiDetail(kind)}>
            {(detail) => (
              <>
                <dl className="divide-y divide-divider">
                  {detail.rows.map((row) => (
                    <div key={row.label} className="flex flex-wrap justify-between gap-x-3 gap-y-0.5 py-2 text-sm">
                      <dt>{row.label}</dt>
                      <dd className="tabular font-semibold">{row.value}</dd>
                    </div>
                  ))}
                </dl>
                {detail.rows.length === 0 && <p className="py-2 text-sm text-muted">Aún no hay datos para mostrar.</p>}
                {detail.note && <p className="text-xs text-muted">{detail.note}</p>}
              </>
            )}
          </LazyPanel>
        </div>
      )}
    </div>
  );
}
