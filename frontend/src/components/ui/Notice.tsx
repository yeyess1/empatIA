import type { ReactNode } from "react";
import { CircleAlert, Info, LoaderCircle } from "lucide-react";

type Tone = "info" | "error" | "loading";

const ICONS = { info: Info, error: CircleAlert, loading: LoaderCircle } as const;

/** Mensaje en bloque: vacío, error amable o cargando. Siempre con ícono + texto. */
export function Notice({ tone = "info", title, children, action }: { tone?: Tone; title: string; children?: ReactNode; action?: ReactNode }) {
  const Icon = ICONS[tone];
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className="flex flex-col items-start gap-3 rounded-xl border border-border bg-surface p-5"
    >
      <div className="flex items-start gap-3">
        <Icon aria-hidden className={`mt-0.5 size-6 shrink-0 ${tone === "error" ? "text-danger" : "text-primary"} ${tone === "loading" ? "animate-spin" : ""}`} />
        <div>
          <p className="font-semibold">{title}</p>
          {children && <div className="mt-1 text-muted">{children}</div>}
        </div>
      </div>
      {action}
    </div>
  );
}
