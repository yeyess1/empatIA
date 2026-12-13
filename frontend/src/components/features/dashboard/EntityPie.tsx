"use client";

import { useState } from "react";
import { formatNumber } from "@/lib/format";
import type { DashboardBar, Metric } from "@/types/dashboard";
import { compactMoney, MEASURES, type Measure } from "./measure";

const SLOTS = 5;

/**
 * El color sigue a la entidad, nunca a su puesto: la primera vez que aparece una entidad recibe el
 * siguiente color libre y lo conserva aunque cambien los filtros. Pasadas 5 entidades, el resto va a «Otras».
 */
const slotOf = new Map<string, number>();
function colorFor(key: string): string {
  if (!slotOf.has(key) && slotOf.size < SLOTS) slotOf.set(key, slotOf.size + 1);
  const slot = slotOf.get(key);
  return slot ? `var(--viz-cat-${slot})` : "var(--viz-cat-other)";
}

interface Slice {
  key: string;
  label: string;
  value: number;
  color: string;
  bar: DashboardBar;
  start: number; // ángulo en radianes, 0 = arriba, sentido horario
  end: number;
}

const R = 90; // radio exterior
const r = 58; // radio interior (dona)

function arc(start: number, end: number): string {
  const p = (radius: number, a: number) => [100 + radius * Math.sin(a), 100 - radius * Math.cos(a)].map((v) => v.toFixed(2)).join(",");
  // Un solo sector de 360°: dos medios arcos (SVG no dibuja un arco que empieza y termina en el mismo punto).
  if (end - start >= Math.PI * 2 - 1e-6) {
    return `M${p(R, 0)}A${R},${R} 0 1 1 ${p(R, Math.PI)}A${R},${R} 0 1 1 ${p(R, 0)}M${p(r, 0)}A${r},${r} 0 1 0 ${p(r, Math.PI)}A${r},${r} 0 1 0 ${p(r, 0)}Z`;
  }
  const large = end - start > Math.PI ? 1 : 0;
  return `M${p(R, start)}A${R},${R} 0 ${large} 1 ${p(R, end)}L${p(r, end)}A${r},${r} 0 ${large} 0 ${p(r, start)}Z`;
}

/**
 * «Por entidad» como torta (dona): qué parte del total entregó cada entidad.
 * `people` es el total de personas distintas: una persona apoyada por dos entidades cuenta en las dos porciones,
 * así que en «Personas» la suma puede superar ese total y se aclara.
 */
export function EntityPie({ bars, measure, people }: { bars: DashboardBar[]; measure: Measure; people: Metric }) {
  const [hover, setHover] = useState<string | null>(null);
  const pick = (b: DashboardBar) => (measure === "people" ? b.people : b.amount);
  const fmt = (v: number) => (measure === "people" ? formatNumber(v) : compactMoney(v));

  // Se registran en orden alfabético para que el color de cada entidad no dependa de su tamaño.
  [...bars].sort((a, b) => a.label.localeCompare(b.label, "es")).forEach((b) => colorFor(b.key));

  const drawable = bars.filter((b) => pick(b).value != null && (pick(b).value ?? 0) > 0);
  const hidden = bars.filter((b) => !drawable.includes(b));
  const total = drawable.reduce((a, b) => a + (pick(b).value ?? 0), 0);

  const sorted = [...drawable].sort((a, b) => (pick(b).value ?? 0) - (pick(a).value ?? 0));
  const turn = (b: DashboardBar) => ((pick(b).value ?? 0) / total) * Math.PI * 2;
  const slices: Slice[] = sorted.map((b, i) => {
    const start = sorted.slice(0, i).reduce((a, x) => a + turn(x), 0);
    return { key: b.key, label: b.label, value: pick(b).value ?? 0, color: colorFor(b.key), bar: b, start, end: start + turn(b) };
  });

  const focus = slices.find((s) => s.key === hover);
  const overlap = measure === "people" && people.value != null && total > people.value;

  return (
    <section aria-labelledby="t-entidad" className="rounded-2xl border border-border bg-surface p-4 sm:p-6">
      <h2 id="t-entidad" className="font-serif text-xl font-semibold">Por entidad</h2>
      <p className="text-sm text-muted">Parte de {MEASURES[measure].label.toLowerCase()} que aportó cada entidad</p>

      {bars.length === 0 ? (
        <p className="mt-4 text-muted">No hay entregas con estos filtros.</p>
      ) : slices.length <= 1 ? (
        // Una sola entidad con cifra visible: una torta de una porción no dice nada; basta la cifra.
        <div className="mt-4 flex flex-col gap-3">
          {slices.length === 1 && (
            <div className="rounded-xl bg-background p-4">
              <p className="text-sm text-muted">
                {hidden.length === 0 ? "Toda la entrega con estos filtros la hizo" : "Única entidad con cifra visible"}
              </p>
              <p className="mt-1 text-lg font-semibold">{slices[0].label}</p>
              <p className="mt-2 text-3xl font-semibold">{fmt(slices[0].value)}</p>
              <p className="text-sm text-muted">
                {measure === "people" ? `personas · ${slices[0].bar.amount.display}` : `entregados · ${slices[0].bar.people.display} personas`}
              </p>
            </div>
          )}
          {hidden.length > 0 && (
            <ul className="flex flex-col gap-1 text-sm text-muted">
              {hidden.map((b) => (
                <li key={b.key} className="flex items-center gap-3 px-2 py-1">
                  <span aria-hidden className="size-3.5 shrink-0 rounded-sm border border-border bg-viz-empty" />
                  <span className="flex-1 leading-tight">{b.label}</span>
                  <span>menos de 10 personas</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : (
        <div className="mt-4 flex flex-col items-center gap-5 sm:flex-row sm:items-start">
          <svg viewBox="0 0 200 200" className="w-48 shrink-0" role="group" aria-label={`Torta por entidad: ${MEASURES[measure].label.toLowerCase()}`}>
            {slices.map((s) => (
              <path
                key={s.key}
                d={arc(s.start, s.end)}
                fill={s.color}
                stroke="var(--surface)"
                strokeWidth={2}
                strokeLinejoin="round"
                fillRule="evenodd"
                tabIndex={0}
                role="img"
                aria-label={`${s.label}: ${fmt(s.value)}, ${Math.round((s.value / total) * 100)} %`}
                className="cursor-pointer outline-none transition-opacity"
                style={{ opacity: hover && hover !== s.key ? 0.45 : 1 }}
                onPointerEnter={() => setHover(s.key)}
                onPointerLeave={() => setHover(null)}
                onFocus={() => setHover(s.key)}
                onBlur={() => setHover(null)}
              />
            ))}
            {/* Centro: el total o la porción señalada. */}
            <text x="100" y="98" textAnchor="middle" className="fill-foreground font-semibold" style={{ fontSize: focus ? 24 : 22 }}>
              {focus ? `${Math.round((focus.value / total) * 100)} %` : fmt(total)}
            </text>
            <text x="100" y="118" textAnchor="middle" className="fill-muted" style={{ fontSize: 11 }}>
              {focus ? fmt(focus.value) : measure === "amount" ? "entregados" : overlap ? "suma por entidad" : "personas"}
            </text>
          </svg>

          <ul className="flex w-full flex-col gap-1 text-sm">
            {slices.map((s) => (
              <li
                key={s.key}
                className={`flex items-center gap-3 rounded-md px-2 py-1.5 transition-colors ${hover === s.key ? "bg-divider" : ""}`}
                onPointerEnter={() => setHover(s.key)}
                onPointerLeave={() => setHover(null)}
              >
                <span aria-hidden className="size-3.5 shrink-0 rounded-sm" style={{ background: s.color }} />
                <span className="flex-1 leading-tight">
                  {s.label}
                  <span className="block text-xs text-muted">
                    {measure === "people" ? s.bar.amount.display : `${s.bar.people.display} personas`}
                  </span>
                </span>
                <span className="text-right">
                  <span className="tabular block font-semibold">{fmt(s.value)}</span>
                  <span className="tabular block text-xs text-muted">{Math.round((s.value / total) * 100)} %</span>
                </span>
              </li>
            ))}
            {hidden.map((b) => (
              <li key={b.key} className="flex items-center gap-3 px-2 py-1.5 text-muted">
                <span aria-hidden className="size-3.5 shrink-0 rounded-sm border border-border bg-viz-empty" />
                <span className="flex-1 leading-tight">{b.label}</span>
                <span>&lt;10 · no se dibuja</span>
              </li>
            ))}
            {overlap && (
              <li className="mt-2 px-2 text-xs text-muted">
                Hay personas apoyadas por más de una entidad: por eso la suma ({fmt(total)}) es mayor que las{" "}
                {people.display} personas apoyadas.
              </li>
            )}
          </ul>
        </div>
      )}
    </section>
  );
}
