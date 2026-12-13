import { Banknote, CopyX, HandHeart, Users } from "lucide-react";
import type { ReactNode } from "react";
import { formatNumber } from "@/lib/format";
import type { Dashboard, DashboardBar, Metric, ProgramBudget } from "@/types/dashboard";
import { EntityPie } from "./EntityPie";
import { compactMoney, MEASURES, type Measure } from "./measure";

/** Indicadores, barras por tipo y entidad, presupuesto por programa y comerciantes registrados. */
/** `children` va justo después de los indicadores (la sección por comuna, con el mapa). */
export function DashboardBody({ data, measure, children }: { data: Dashboard; measure: Measure; children?: ReactNode }) {
  const i = data.indicators;
  return (
    <>
      <section aria-labelledby="t-indicadores" className="grid gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <h2 id="t-indicadores" className="sr-only">Indicadores principales</h2>
        <Hero metric={i.peopleSupported} money={i.moneyDelivered} />
        <dl className="grid grid-cols-2 gap-4">
          <Tile icon={<Banknote aria-hidden className="size-5" />} label="Dinero entregado" metric={i.moneyDelivered} note={inKindNote(i.inKindDeliveries)} />
          <Tile icon={<Users aria-hidden className="size-5" />} label="Registrados aún sin apoyo" metric={i.registeredWithoutSupport} />
          <Tile icon={<CopyX aria-hidden className="size-5" />} label="Duplicados evitados" metric={i.duplicatesAvoided} />
          <Tile
            icon={<HandHeart aria-hidden className="size-5" />}
            label="Afectados atendidos"
            metric={i.attendedPct == null ? { value: null, suppressed: false, display: "Sin dato" } : { value: i.attendedPct, suppressed: false, display: `${i.attendedPct} %` }}
            note={i.attendedPct == null ? i.attendedNote : undefined}
          />
        </dl>
      </section>

      {children}

      <div className="grid gap-4 lg:grid-cols-2">
        <Bars id="t-tipo" title="Por tipo de apoyo" bars={data.bySupportType} measure={measure} />
        <EntityPie bars={data.byEntity} measure={measure} people={i.peopleSupported} />
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <Programs programs={data.programs} />
        <Registered data={data} />
      </div>
    </>
  );
}

/** «12 entregas en especie»: no suman pesos, se cuentan aparte (misma regla «<10»). */
function inKindNote(m: Metric | undefined): string | undefined {
  if (!m) return undefined;
  if (m.suppressed) return `${m.display} entregas en especie`;
  if (!m.value) return undefined;
  return `${m.display} ${m.value === 1 ? "entrega" : "entregas"} en especie`;
}

function Card({ labelledBy, children, className = "" }: { labelledBy: string; children: ReactNode; className?: string }) {
  return (
    <section aria-labelledby={labelledBy} className={`rounded-2xl border border-border bg-surface p-4 sm:p-6 ${className}`}>
      {children}
    </section>
  );
}

/** La cifra con la que abre el tablero (una sola por vista). */
function Hero({ metric, money }: { metric: Metric; money: Metric }) {
  return (
    <div className="flex flex-col justify-center rounded-2xl bg-primary p-6 text-white sm:p-8">
      <p className="text-sm font-semibold uppercase tracking-wide text-white/80">Personas apoyadas</p>
      <p className="mt-1 text-6xl font-semibold leading-none sm:text-7xl">{metric.display}</p>
      <p className="mt-3 text-lg text-white/90">
        {money.suppressed ? "Monto protegido: menos de 10 personas" : `con ${money.display} entregados`}
      </p>
    </div>
  );
}

function Tile({ icon, label, metric, note }: { icon: ReactNode; label: string; metric: Metric; note?: string }) {
  return (
    <div className="flex flex-col rounded-2xl border border-border bg-surface p-4">
      <dt className="flex items-center gap-2 text-sm text-muted">
        <span className="text-primary">{icon}</span>
        {label}
      </dt>
      <dd className="mt-2 text-2xl font-semibold leading-tight sm:text-3xl">{metric.display}</dd>
      {metric.suppressed && <dd className="text-xs text-muted">Menos de 10: cifra protegida</dd>}
      {note && <dd className="mt-1 text-xs text-muted">{note}</dd>}
    </div>
  );
}

/* ---------- Barras horizontales (una sola serie, valor en la punta) ---------- */

function Bars({ id, title, bars, measure }: { id: string; title: string; bars: DashboardBar[]; measure: Measure }) {
  const pick = (b: DashboardBar) => (measure === "people" ? b.people : b.amount);
  const max = Math.max(...bars.map((b) => pick(b).value ?? 0), 1);
  // De mayor a menor según lo que se está viendo; las cifras protegidas van al final.
  const sorted = [...bars].sort((a, b) => (pick(b).value ?? -1) - (pick(a).value ?? -1));
  return (
    <Card labelledBy={id}>
      <h2 id={id} className="font-serif text-xl font-semibold">{title}</h2>
      <p className="text-sm text-muted">{MEASURES[measure].label}</p>
      {bars.length === 0 ? (
        <p className="mt-4 text-muted">No hay entregas con estos filtros.</p>
      ) : (
        <ul className="mt-4 flex flex-col gap-3">
          {sorted.map((b) => {
            const m = pick(b);
            const share = m.value == null ? 0 : m.value / max;
            return (
              <li
                key={b.key}
                tabIndex={0}
                aria-label={`${b.label}: ${b.people.display} personas apoyadas, ${b.amount.display}`}
                className="group relative rounded-md outline-offset-4"
              >
                <p className="text-sm font-semibold">{b.label}</p>
                <div className="mt-1 flex items-center gap-2">
                  {m.suppressed ? (
                    <span className="text-sm text-muted">Menos de 10 personas: cifra protegida</span>
                  ) : (
                    <>
                      <span
                        aria-hidden
                        className="h-4 min-w-0.5 rounded-r-[4px] bg-viz-data transition-[width] duration-300 group-hover:brightness-110"
                        style={{ width: `calc((100% - 6.5rem) * ${share})` }}
                      />
                      <span className="tabular text-sm">{measure === "people" ? formatNumber(m.value ?? 0) : compactMoney(m.value ?? 0)}</span>
                    </>
                  )}
                </div>
                <div
                  role="presentation"
                  className="pointer-events-none invisible absolute right-0 top-0 z-10 rounded-lg border border-border bg-surface px-3 py-2 text-sm shadow-lg group-hover:visible group-focus-visible:visible"
                >
                  <p className="font-semibold">{b.people.display} personas</p>
                  <p className="text-muted">{b.amount.display}</p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

/* ---------- Presupuesto frente a entregado ---------- */

function Programs({ programs }: { programs: ProgramBudget[] }) {
  const sorted = [...programs].sort((a, b) => (b.executedPct ?? -1) - (a.executedPct ?? -1));
  return (
    <Card labelledBy="t-programas">
      <h2 id="t-programas" className="font-serif text-xl font-semibold">Presupuesto y entregado por programa</h2>
      <p className="text-sm text-muted">Qué parte del presupuesto público de cada programa ya llegó a las personas</p>
      {sorted.length === 0 ? (
        <p className="mt-4 text-muted">No hay programas con estos filtros.</p>
      ) : (
        <ul className="mt-4 flex flex-col divide-y divide-divider">
          {sorted.map((p) => {
            const pct = p.executedPct;
            return (
              <li key={p.id} className="py-3 first:pt-0 last:pb-0">
                <div className="flex items-baseline justify-between gap-3">
                  <p className="font-semibold leading-snug">{p.name}</p>
                  <p className="shrink-0 text-lg font-semibold">{pct == null ? "—" : `${pct.toLocaleString("es-CO")} %`}</p>
                </div>
                <p className="text-sm text-muted">{p.entityName}</p>
                {pct != null && (
                  <div
                    className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-viz-track"
                    role="meter"
                    aria-label={`${p.name}: presupuesto ejecutado`}
                    aria-valuenow={pct}
                    aria-valuemin={0}
                    aria-valuemax={100}
                  >
                    <div className="h-full rounded-full bg-viz-data" style={{ width: `${Math.min(Math.max(pct, 0), 100)}%` }} />
                  </div>
                )}
                <p className="tabular mt-1 text-sm text-muted">
                  {p.delivered.suppressed ? "Menos de 10 personas: monto protegido" : `${p.delivered.display} entregados`}
                  {" de "}
                  {p.budget == null ? "presupuesto sin publicar" : compactMoney(p.budget)}
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

/* ---------- Comerciantes registrados: barra segmentada informales / formales ---------- */

function Registered({ data }: { data: Dashboard }) {
  const { registeredTotal, registeredInformal, registeredFormal, registeredWithoutSupport } = data.indicators;
  const informal = registeredInformal.value;
  const formal = registeredFormal.value;
  const canSplit = informal != null && formal != null && informal + formal > 0;
  const parts = canSplit
    ? [
        { key: "informal", label: "Informales", metric: registeredInformal, value: informal, color: "bg-viz-data text-white" },
        { key: "formal", label: "Formales", metric: registeredFormal, value: formal, color: "bg-viz-data-2 text-foreground" },
      ]
    : [];
  const total = canSplit ? informal + formal : 0;
  // Registrados con al menos un apoyo = total − sin apoyo (ambas cifras ya son públicas).
  const withSupport =
    registeredTotal.value != null && registeredWithoutSupport.value != null
      ? Math.max(registeredTotal.value - registeredWithoutSupport.value, 0)
      : null;
  return (
    <Card labelledBy="t-registro" className="lg:self-start">
      <h2 id="t-registro" className="font-serif text-xl font-semibold">Comerciantes registrados</h2>
      <p className="text-sm text-muted">Unidades productivas en el registro único</p>
      <p className="mt-4 text-4xl font-semibold">{registeredTotal.display}</p>

      {canSplit ? (
        <>
          <div
            className="mt-4 flex h-7 w-full gap-0.5"
            role="img"
            aria-label={parts.map((p) => `${p.label}: ${p.metric.display} (${Math.round((p.value / total) * 100)} %)`).join(", ")}
          >
            {parts.map((p) => {
              const share = Math.round((p.value / total) * 100);
              return (
                p.value > 0 && (
                  <div
                    key={p.key}
                    className={`flex items-center overflow-visible rounded px-2 text-sm font-semibold ${p.color}`}
                    style={{ width: `${(p.value / total) * 100}%` }}
                  >
                    {share >= 18 && `${share} %`}
                  </div>
                )
              );
            })}
          </div>
          <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm">
            {parts.map((p) => (
              <li key={p.key} className="flex items-center gap-2">
                <span aria-hidden className={`size-3 rounded-sm ${p.color.split(" ")[0]}`} />
                {p.label} <span className="tabular text-muted">{p.metric.display}</span>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="mt-3 text-sm text-muted">Informales y formales: menos de 10 en algún grupo, cifras protegidas.</p>
      )}

      <dl className="mt-5 grid grid-cols-2 gap-4 border-t border-divider pt-4">
        {withSupport != null && (
          <div>
            <dt className="text-sm text-muted">Con al menos un apoyo</dt>
            <dd className="text-2xl font-semibold">{withSupport > 0 && withSupport < 10 ? "<10" : formatNumber(withSupport)}</dd>
          </div>
        )}
        <div>
          <dt className="text-sm text-muted">Aún sin ningún apoyo</dt>
          <dd className="text-2xl font-semibold">{registeredWithoutSupport.display}</dd>
        </div>
      </dl>
    </Card>
  );
}
