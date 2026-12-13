import { formatMoney, formatNumber } from "@/lib/format";

/** Qué cifra colorea el mapa y mide las barras. */
export type Measure = "people" | "amount";

export const MEASURES: Record<Measure, { label: string; option: string }> = {
  people: { label: "Personas apoyadas", option: "Personas" },
  amount: { label: "Dinero entregado", option: "Dinero" },
};

/** «$ 849 M», «$ 6,8 M» o «$ 500.000»: compacto para ejes, leyendas y barras. */
export function compactMoney(value: number): string {
  if (Math.abs(value) < 1_000_000) return formatMoney(value);
  const millions = value / 1_000_000;
  return `$ ${millions.toLocaleString("es-CO", { maximumFractionDigits: millions >= 100 ? 0 : 1 })} M`;
}

export function formatMeasure(measure: Measure, value: number): string {
  return measure === "people" ? formatNumber(value) : compactMoney(value);
}
