import { formatMillions } from "@/lib/format";
import type { Dashboard, DashboardBar, Metric } from "@/types/dashboard";

/** Indicadores, barras por tipo y entidad, presupuesto por programa y tabla por comuna. */
export function DashboardBody({ data }: { data: Dashboard }) {
  const i = data.indicators;
  return (
    <>
      <dl className="grid grid-cols-2 gap-3">
        <Kpi metric={i.peopleSupported} label="personas apoyadas" />
        <Kpi metric={i.moneyDelivered} label="dinero entregado" note={inKindNote(i.inKindDeliveries)} />
        <Kpi metric={i.duplicatesAvoided} label="duplicados evitados" />
        <Kpi
          metric={i.attendedPct == null ? { value: null, suppressed: false, display: "Sin dato" } : { value: i.attendedPct, suppressed: false, display: `${i.attendedPct} %` }}
          label="afectados atendidos"
          note={i.attendedPct == null ? i.attendedNote : undefined}
        />
      </dl>

      <section aria-labelledby="t-registro">
        <h2 id="t-registro" className="font-serif text-xl font-semibold">Comerciantes registrados</h2>
        <dl className="mt-3 grid grid-cols-3 gap-3">
          <Kpi metric={i.registeredInformal} label="informales" />
          <Kpi metric={i.registeredFormal} label="formales" />
          <Kpi metric={i.registeredWithoutSupport} label="aún sin apoyo" />
        </dl>
      </section>

      <Bars id="t-tipo" title="Por tipo de apoyo" bars={data.bySupportType} />
      <Bars id="t-entidad" title="Por entidad" bars={data.byEntity} />

      {data.programs.length > 0 && (
        <section aria-labelledby="t-programas">
          <h2 id="t-programas" className="font-serif text-xl font-semibold">Presupuesto y entregado por programa</h2>
          <ul className="mt-3 flex flex-col gap-3">
            {data.programs.map((p) => (
              <li key={p.id} className="rounded-xl border border-border bg-surface p-4">
                <p className="font-semibold">{p.name}</p>
                <p className="text-sm text-muted">{p.entityName}</p>
                <Meter pct={p.executedPct ?? 0} label={`${p.name}: ejecutado`} />
                <p className="tabular mt-1 text-sm">
                  {p.delivered.display} de {p.budget == null ? "presupuesto sin publicar" : formatMillions(p.budget)}
                  {p.executedPct != null && ` · ${p.executedPct} %`}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="t-comunas">
        <h2 id="t-comunas" className="font-serif text-xl font-semibold">Por comuna</h2>
        <div className="mt-3 overflow-x-auto rounded-xl border border-border bg-surface">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">Personas apoyadas, dinero y comerciantes registrados por comuna</caption>
            <thead className="border-b border-border text-muted">
              <tr>
                <th scope="col" className="p-3 font-semibold">Comuna</th>
                <th scope="col" className="p-3 font-semibold">Apoyadas</th>
                <th scope="col" className="p-3 font-semibold">Dinero</th>
                <th scope="col" className="p-3 font-semibold">Sin apoyo</th>
              </tr>
            </thead>
            <tbody className="tabular divide-y divide-divider">
              {data.comunas.map((c) => (
                <tr key={c.id}>
                  <th scope="row" className="p-3 font-normal">{c.name}</th>
                  <td className="p-3">{c.peopleSupported.display}</td>
                  <td className="p-3">{c.amount.display}</td>
                  <td className="p-3">{c.registeredWithoutSupport.display}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

/** «12 entregas en especie»: no suman pesos, se cuentan aparte (misma regla «<10»). */
function inKindNote(m: Metric): string | undefined {
  if (m.suppressed) return `${m.display} entregas en especie`;
  if (!m.value) return undefined;
  return `${m.display} ${m.value === 1 ? "entrega" : "entregas"} en especie`;
}

function Kpi({ metric, label, note }: { metric: Metric; label: string; note?: string }) {
  return (
    <div className="rounded-xl border border-border bg-surface p-4">
      <dt className="sr-only">{label}</dt>
      <dd className="tabular text-2xl">{metric.display}</dd>
      <dd className="text-sm text-muted">{label}</dd>
      {note && <dd className="mt-1 text-xs text-muted">{note}</dd>}
    </div>
  );
}

function Meter({ pct, label }: { pct: number; label: string }) {
  return (
    <div className="mt-2 h-3 w-full overflow-hidden rounded-full bg-divider" role="meter" aria-label={label} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full rounded-full bg-primary" style={{ width: `${Math.min(Math.max(pct, 0), 100)}%` }} />
    </div>
  );
}

function Bars({ id, title, bars }: { id: string; title: string; bars: DashboardBar[] }) {
  if (bars.length === 0) return null;
  const max = Math.max(...bars.map((b) => b.people.value ?? 0), 1);
  return (
    <section aria-labelledby={id}>
      <h2 id={id} className="font-serif text-xl font-semibold">{title}</h2>
      <ul className="mt-3 flex flex-col gap-3">
        {bars.map((b) => (
          <li key={b.key}>
            <div className="flex justify-between gap-2 text-sm">
              <span className="font-semibold">{b.label}</span>
              <span className="tabular">
                {b.people.display} personas · {b.amount.display}
                {b.inKind && inKindNote(b.inKind) ? ` · ${inKindNote(b.inKind)}` : ""}
              </span>
            </div>
            <Meter pct={b.people.suppressed ? 0 : ((b.people.value ?? 0) / max) * 100} label={`${b.label}: personas apoyadas`} />
          </li>
        ))}
      </ul>
    </section>
  );
}
