import type { ReactNode } from "react";

interface ReceiptProps {
  /** Folio en Plex Mono arriba a la derecha: SOL-2026-000123 */
  folio?: string;
  /** Pieza a la izquierda del folio (p. ej. un Sello). */
  corner?: ReactNode;
  children: ReactNode;
  className?: string;
  as?: "article" | "section" | "div";
  labelledBy?: string;
}

/** Comprobante: tarjeta blanca sobre el fondo crema, con folio foliado como un recibo. */
export function Receipt({ folio, corner, children, className = "", as: Tag = "article", labelledBy }: ReceiptProps) {
  return (
    <Tag
      aria-labelledby={labelledBy}
      className={`rounded-xl border border-border bg-surface p-4 shadow-[0_1px_0_rgb(220_215_204)] sm:p-5 ${className}`}
    >
      {(folio || corner) && (
        <div className="mb-3 flex min-h-7 items-start justify-between gap-3 border-b border-dashed border-divider pb-3">
          <div>{corner}</div>
          {folio && <span className="tabular text-sm text-foreground">{folio}</span>}
        </div>
      )}
      {children}
    </Tag>
  );
}

/** Fila de dato de recibo: etiqueta a la izquierda, valor a la derecha. */
export function ReceiptRow({ label, children, mono = false }: { label: string; children: ReactNode; mono?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-divider py-2 last:border-b-0">
      <dt className="text-muted">{label}</dt>
      <dd className={`text-right ${mono ? "tabular" : "font-semibold"}`}>{children}</dd>
    </div>
  );
}
