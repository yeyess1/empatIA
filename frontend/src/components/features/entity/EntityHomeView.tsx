"use client";

import { useEffect, useState } from "react";
import { ArrowRight, CalendarClock, ClipboardPlus, Clock, RotateCw, TriangleAlert, Upload } from "lucide-react";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { formatDate, formatMillions, formatNumber } from "@/lib/format";
import type { AttentionItem, EntityHome, EntitySession } from "@/types/entity";
import { EntityPageHeader } from "./EntityPageHeader";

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
      <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Kpi value={formatNumber(home.deliveries)} label="entregas registradas" />
        <Kpi value={formatMillions(home.amount)} label="entregados" />
        <Kpi value={String(home.activePrograms)} label="programas activos" />
      </dl>

      <section aria-labelledby="atencion" className="mt-8">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 id="atencion" className="font-serif text-xl font-semibold">Necesitan tu atención</h2>
            <p className="text-sm text-muted">Revisa primero los asuntos pendientes de tu entidad.</p>
          </div>
          <span className="tabular rounded-md border border-border px-2 text-sm text-muted">{attention.reduce((n, a) => n + (a.count ?? 1), 0)} pendientes</span>
        </div>
        <ul className="mt-3 divide-y divide-divider rounded-xl border border-border bg-surface">
          {attention.map((item) => <AttentionRow key={item.kind} item={item} />)}
        </ul>
      </section>

      <section aria-labelledby="acciones" className="mt-8">
        <h2 id="acciones" className="font-serif text-xl font-semibold">Acciones frecuentes</h2>
        <div className="mt-3 flex flex-col gap-3 sm:flex-row">
          <ButtonLink href="/entidades/carga" icon={<Upload aria-hidden className="size-5" />}>Cargar archivo</ButtonLink>
          <span aria-disabled className="inline-flex min-h-touch items-center justify-center gap-2 rounded-lg border-2 border-border px-5 font-semibold text-muted">
            <ClipboardPlus aria-hidden className="size-5" /> Registrar entrega · Pronto
          </span>
        </div>
      </section>
    </>
  );
}

function Kpi({ value, label }: { value: string; label: string }) {
  return (
    <div className="rounded-xl border border-border bg-surface p-4">
      <dt className="sr-only">{label}</dt>
      <dd className="tabular text-3xl">{value}</dd>
      <dd className="text-sm text-muted">{label}</dd>
    </div>
  );
}

const TAG_ICON = { solicitudes: Clock, duplicados: TriangleAlert, disputas: TriangleAlert, convenio: CalendarClock, vencimiento: CalendarClock };

function AttentionRow({ item }: { item: AttentionItem }) {
  const Icon = TAG_ICON[item.kind];
  return (
    <li className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center">
      <p className="flex flex-1 items-center gap-2 font-semibold">
        <Icon aria-hidden className={`size-5 shrink-0 ${item.tone === "warning" ? "text-warning" : "text-primary"}`} />
        <span>{item.count !== undefined && <span className="tabular">{item.count} </span>}{item.text}</span>
      </p>
      <span className={`inline-flex items-center gap-1 text-sm font-semibold ${item.tone === "warning" ? "text-warning" : "text-primary"}`}>
        <Icon aria-hidden className="size-4" /> {item.tag}
      </span>
      <span className="inline-flex min-h-touch items-center gap-1 text-sm font-semibold text-muted sm:ml-4">
        {item.actionLabel} <ArrowRight aria-hidden className="size-4" /> <span className="text-xs">(pronto)</span>
      </span>
    </li>
  );
}
