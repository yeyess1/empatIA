import { formatDate } from "@/lib/format";
import type { TimelineStep } from "@/types";

/** Línea de tiempo de la solicitud: ● hecho · ○ pendiente, con la palabra «hecho/pendiente» para lectores de pantalla. */
export function Timeline({ steps }: { steps: TimelineStep[] }) {
  return (
    <ol className="mt-2 flex flex-col">
      {steps.map((step, index) => (
        <li key={step.label} className="relative flex items-center gap-3 py-1.5">
          {index < steps.length - 1 && (
            <span aria-hidden className="absolute top-1/2 left-[7px] h-full w-0.5 bg-divider" />
          )}
          <span
            aria-hidden
            className={`relative z-10 size-4 shrink-0 rounded-full border-2 ${
              step.done ? "border-primary bg-primary" : "border-field bg-surface"
            }`}
          />
          <span className={step.done ? "text-foreground" : "text-muted"}>
            {step.label}
            {step.date && <span className="tabular">, {formatDate(step.date, false)}</span>}
            <span className="sr-only">{step.done ? " (hecho)" : " (pendiente)"}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}
