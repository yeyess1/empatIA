import { CircleCheck, CircleX, Download, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Textarea } from "@/components/ui/Field";
import type { BatchPreview } from "@/types/entity";
import { downloadErrorReport } from "./csv";

export type Decision = { action: "excluir" } | { action: "registrar"; justification: string };

interface Props {
  preview: BatchPreview;
  decisions: Record<number, Decision | undefined>;
  onDecide: (row: number, decision: Decision) => void;
  showMissing: boolean;
}

/** Paso 4 · Revisión: listas, con errores (informe descargable) y posibles duplicados fila por fila. */
export function BatchReview({ preview, decisions, onDecide, showMissing }: Props) {
  return (
    <div className="flex flex-col gap-5">
      <p className="tabular text-lg">{preview.totalRows} filas · {preview.fileName}</p>
      <ul className="grid gap-3 sm:grid-cols-3">
        <Summary Icon={CircleCheck} tone="text-success" count={preview.ready} label="listas para registrar" />
        <Summary Icon={CircleX} tone="text-danger" count={preview.errors.length} label="con errores" />
        <Summary Icon={TriangleAlert} tone="text-warning" count={preview.duplicates.length} label="posibles duplicados" />
      </ul>

      <section aria-labelledby="errores" className="rounded-xl border border-border bg-surface p-4">
        <h2 id="errores" className="font-semibold">Filas con errores</h2>
        <p className="text-sm text-muted">No se registran. Corrígelas en tu archivo y súbelas en otro lote.</p>
        <ul className="mt-2 text-sm">
          {preview.errors.map((e) => (
            <li key={e.row} className="flex gap-3 border-b border-divider py-2 last:border-0">
              <span className="tabular w-16 shrink-0">Fila {e.row}</span>
              <span className="tabular w-24 shrink-0">{e.doc}</span>
              <span>{e.detail}</span>
            </li>
          ))}
        </ul>
        <Button variant="secondary" className="mt-3" onClick={() => downloadErrorReport(preview.errors)} icon={<Download aria-hidden className="size-5" />}>
          Descargar informe de errores
        </Button>
      </section>

      <section aria-labelledby="duplicados" className="rounded-xl border border-border bg-surface p-4">
        <h2 id="duplicados" className="font-semibold">Posibles duplicados: decide fila por fila</h2>
        <p className="text-sm text-muted">Si registras de todas formas, la justificación queda visible para el ente de control.</p>
        <ul className="mt-3 flex flex-col gap-4">
          {preview.duplicates.map((d) => {
            const decision = decisions[d.row];
            const missing = showMissing && (!decision || (decision.action === "registrar" && decision.justification.trim().length < 10));
            return (
              <li key={d.row} className={`rounded-lg border p-3 ${missing ? "border-2 border-danger" : "border-divider"}`}>
                <p className="flex flex-wrap gap-x-3">
                  <span className="tabular font-semibold">Fila {d.row}</span>
                  <span className="tabular">{d.doc}</span>
                  <span className="text-muted">{d.detail}</span>
                </p>
                <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label={`Decisión para la fila ${d.row}`}>
                  <Button variant={decision?.action === "excluir" ? "primary" : "secondary"} aria-pressed={decision?.action === "excluir"} onClick={() => onDecide(d.row, { action: "excluir" })}>Excluir</Button>
                  <Button variant={decision?.action === "registrar" ? "primary" : "secondary"} aria-pressed={decision?.action === "registrar"} onClick={() => onDecide(d.row, { action: "registrar", justification: decision?.action === "registrar" ? decision.justification : "" })}>Registrar de todas formas</Button>
                </div>
                {decision?.action === "registrar" && (
                  <label className="mt-2 block">
                    <span className="text-sm font-semibold">Justificación (obligatoria)</span>
                    <Textarea className="mt-1 min-h-20" value={decision.justification} onChange={(e) => onDecide(d.row, { action: "registrar", justification: e.target.value })} placeholder="Ejemplo: es un apoyo de otro programa, con soporte del acta 12" />
                  </label>
                )}
                {missing && <p role="alert" className="mt-2 text-sm font-semibold text-danger">Decide esta fila{decision?.action === "registrar" ? " y escribe la justificación" : ""}.</p>}
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}

function Summary({ Icon, tone, count, label }: { Icon: typeof CircleCheck; tone: string; count: number; label: string }) {
  return (
    <li className="flex items-center gap-3 rounded-xl border border-border bg-surface p-4">
      <Icon aria-hidden className={`size-7 shrink-0 ${tone}`} />
      <p>
        <span className="tabular block text-2xl">{count}</span>
        <span className="text-sm text-muted">{label}</span>
      </p>
    </li>
  );
}
