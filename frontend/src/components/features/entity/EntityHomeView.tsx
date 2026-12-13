"use client";

import { useEffect, useState } from "react";
import { CASE_UPDATED_EVENT } from "./AssistantCards";
import { ClipboardPlus, RotateCw, Upload } from "lucide-react";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { formatDate, formatMillions, formatNumber } from "@/lib/format";
import type { EntityHome, EntitySession } from "@/types/entity";
import { EntityPageHeader } from "./EntityPageHeader";
import { AttentionRow } from "./AttentionRow";
import { KpiCard } from "./KpiCard";

type Load = { status: "loading" } | { status: "error" } | { status: "ready"; home: EntityHome };

/** Vista 2.3 · Lo primero son los pendientes, no los gráficos. */
export function EntityHomeView({ session }: { session: EntitySession }) {
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    import("@/lib/data")
      .then(({ repo }) => repo.getEntityHome())
      .then((home) => active && setLoad({ status: "ready", home }))
      .catch(() => active && setLoad({ status: "error" }));
    return () => {
      active = false;
    };
  }, [attempt]);

  // Las cifras y pendientes se actualizan cuando un caso se resuelve desde el asistente.
  useEffect(() => {
    const onUpdated = () => setAttempt((n) => n + 1);
    window.addEventListener(CASE_UPDATED_EVENT, onUpdated);
    return () => window.removeEventListener(CASE_UPDATED_EVENT, onUpdated);
  }, []);

  if (session.kind !== "entidad") {
    return (
      <>
        <EntityPageHeader session={session} />
        <Notice title={session.kind === "control" ? "La vista del ente de control llega en la siguiente entrega" : "La administración de la plataforma llega en la siguiente entrega"}>
          Mientras tanto, entra con el acceso de Alcaldía o Fundación para ver el inicio y la carga masiva.
        </Notice>
      </>
    );
  }
  if (load.status === "loading") return <Notice tone="loading" title="Cargando tus pendientes…" />;
  if (load.status === "error") {
    return <Notice tone="error" title="No pudimos cargar tus pendientes" action={<Button variant="secondary" onClick={() => { setLoad({ status: "loading" }); setAttempt((n) => n + 1); }} icon={<RotateCw aria-hidden className="size-5" />}>Intentar de nuevo</Button>} />;
  }

  const { home } = load;
  const attention = home.attention.filter((a) => a.kind !== "convenio" || session.agreement);
  return (
    <>
      <EntityPageHeader session={session} />
      {session.agreement && (
        <p className="mb-4 text-sm text-muted">
          Convenio N.° <span className="tabular">{session.agreement.number}</span> · Vigente hasta <span className="tabular">{formatDate(session.agreement.validUntil)}</span>
        </p>
      )}
      <section aria-labelledby="acciones">
        <h2 id="acciones" className="sr-only">Acciones frecuentes</h2>
        <div className="flex flex-col gap-3 sm:flex-row">
          <ButtonLink href="/entidades/entregas/nueva" icon={<ClipboardPlus aria-hidden className="size-5" />}>Registrar entrega</ButtonLink>
          <ButtonLink href="/entidades/carga" variant="secondary" icon={<Upload aria-hidden className="size-5" />}>Cargar archivo</ButtonLink>
        </div>
      </section>

      <div className="mt-6 grid grid-cols-1 items-start gap-3 sm:grid-cols-3">
        <KpiCard kind="entregas" value={formatNumber(home.deliveries)} label="entregas registradas" />
        <KpiCard
          kind="monto"
          value={formatMillions(home.amount)}
          label={home.inKindDeliveries ? `entregados · ${formatNumber(home.inKindDeliveries)} ${home.inKindDeliveries === 1 ? "entrega" : "entregas"} en especie` : "entregados"}
        />
        <KpiCard kind="programas" value={String(home.activePrograms)} label="programas activos" />
      </div>

      <section aria-labelledby="atencion" className="mt-8">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 id="atencion" className="font-serif text-xl font-semibold">Necesitan tu atención</h2>
            <p className="text-sm text-muted">Revisa primero los asuntos pendientes de tu entidad.</p>
          </div>
          <span className="tabular rounded-md border border-border px-2 text-sm text-muted">{attention.reduce((n, a) => n + (a.count ?? 1), 0)} pendientes</span>
        </div>
        <ul className="mt-3 divide-y divide-divider rounded-xl border border-border bg-surface">
          {attention.map((item) => <AttentionRow key={item.kind} item={item} session={session} />)}
        </ul>
        <p className="mt-2 text-sm text-muted">Toca una fila para ver los casos. Cada caso abre su ficha.</p>
      </section>
    </>
  );
}
