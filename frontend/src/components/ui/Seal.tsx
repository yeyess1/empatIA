type SealVariant = "constancia" | "entregado" | "cerrado";

const TEXT: Record<SealVariant, { main: string; sub?: string }> = {
  constancia: { main: "Constancia emitida", sub: "· Verificado ·" },
  entregado: { main: "Entregado" },
  cerrado: { main: "Reporte cerrado", sub: "· Verificado ·" },
};

interface SealProps {
  variant?: SealVariant;
  size?: "sm" | "lg";
  /** Anima la entrada del sello (se apaga con prefers-reduced-motion). */
  stamp?: boolean;
}

/**
 * Sello en rojo lacre. Es la ÚNICA pieza de la interfaz en ese color.
 * Aparece al confirmar una solicitud, al consultar un apoyo entregado y al cerrar un reporte.
 */
export function Seal({ variant = "constancia", size = "lg", stamp = false }: SealProps) {
  const { main, sub } = TEXT[variant];
  const sizing =
    size === "lg"
      ? "px-5 py-3 text-base border-[3px] rounded-xl"
      : "px-2 py-0.5 text-xs border-2 rounded-md";
  return (
    <span
      className={`inline-flex -rotate-[4deg] flex-col items-center border-double border-seal font-semibold uppercase tracking-wider text-seal ${sizing}`}
      style={stamp ? { animation: "stamp-in 280ms ease-out both" } : undefined}
    >
      <span>{main}</span>
      {sub && <span className="text-sm tracking-[0.2em]">{sub}</span>}
    </span>
  );
}
