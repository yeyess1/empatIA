"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Ban, Check, ChevronRight, CircleCheck, CircleHelp, Clock, Inbox, RotateCw, Search } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Field";
import { Notice } from "@/components/ui/Notice";
import { CASE_UPDATED_EVENT } from "./AssistantCards";
import { EntityPageHeader } from "./EntityPageHeader";
import type { EntitySession, InboxFilter, InboxPage, InboxRow } from "@/types/entity";

const FILTERS: { value: InboxFilter; label: string }[] = [
  { value: "received", label: "Por revisar" },
  { value: "in_review", label: "En revisión" },
  { value: "approved", label: "Aprobadas" },
  { value: "all", label: "Todas" },
];

/** Estado = ícono + palabra (nunca solo color). */
const STATUS_LOOK: Record<string, { Icon: typeof Check; tone: string }> = {
  received: { Icon: Clock, tone: "text-primary" },
  missing_evidence: { Icon: CircleHelp, tone: "text-warning" },
  in_review: { Icon: Clock, tone: "text-primary" },
  info_pending: { Icon: CircleHelp, tone: "text-warning" },
  approved: { Icon: Check, tone: "text-success" },
  rejected: { Icon: Ban, tone: "text-foreground" },
  delivered: { Icon: CircleCheck, tone: "text-success" },
};

/** A partir de este número de días esperando, la fila se marca para atenderla primero. */
const LATE_DAYS = 5;

type Load = { status: "loading" } | { status: "error" } | { status: "ready"; page: InboxPage };

const waiting = (days: number) => (days === 0 ? "Hoy" : days === 1 ? "1 día" : `${days} días`);

/** Vista 2.5 · Bandeja de solicitudes: lista filtrable; cada fila abre la ficha del caso. */
export function InboxView({ session }: { session: EntitySession }) {
  const [filter, setFilter] = useState<InboxFilter>("received");
  const [query, setQuery] = useState("");
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (session.kind !== "entidad") return;
    let active = true;
    import("@/lib/data")
      .then(({ repo }) => repo.getInbox(filter))
      .then((page) => active && setLoad({ status: "ready", page }))
      .catch(() => active && setLoad({ status: "error" }));
    return () => {
      active = false;
    };
  }, [filter, attempt, session.kind]);

  useEffect(() => {
    const onUpdated = () => setAttempt((n) => n + 1);
    window.addEventListener(CASE_UPDATED_EVENT, onUpdated);
    return () => window.removeEventListener(CASE_UPDATED_EVENT, onUpdated);
  }, []);

  const rows = useMemo(() => {
    if (load.status !== "ready") return [];
    const q = query.trim().toLowerCase();
    if (!q) return load.page.rows;
    return load.page.rows.filter((r) =>
      [r.folio, r.doc, r.supportLabel, r.comuna, r.tradeLabel, r.channelLabel].some((v) => v.toLowerCase().includes(q)),
    );
  }, [load, query]);

  if (session.kind !== "entidad") {
    return (
      <>
        <EntityPageHeader session={session} section="Solicitudes" />
        <Notice title="La bandeja es de cada entidad">Entra con el acceso de Alcaldía o Fundación para ver sus solicitudes.</Notice>
      </>
    );
  }

  const choose = (value: InboxFilter) => {
    if (value === filter) return;
    setLoad({ status: "loading" });
    setFilter(value);
  };

  return (
    <>
      <EntityPageHeader session={session} section="Solicitudes" />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-serif text-xl font-semibold lg:text-2xl">Bandeja de solicitudes</h2>
          <p className="text-sm text-muted">Las más antiguas van primero. Abre una para revisarla y decidir.</p>
        </div>
        <label className="relative w-full sm:w-72">
          <span className="sr-only">Buscar en la bandeja</span>
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted" />
          <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Folio, documento o comuna" className="pl-10" />
        </label>
      </div>

      <div role="group" aria-label="Filtrar por estado" className="mt-4 flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <button
            key={f.value}
            type="button"
            aria-pressed={filter === f.value}
            onClick={() => choose(f.value)}
            className={`min-h-touch rounded-lg border px-4 font-semibold ${filter === f.value ? "border-primary bg-primary text-white" : "border-border bg-surface text-primary hover:bg-divider"}`}
          >
            {f.label}
            {filter === f.value && load.status === "ready" && <span className="tabular ml-2 text-sm opacity-80">{load.page.total}</span>}
          </button>
        ))}
      </div>

      <div className="mt-4">
        {load.status === "loading" && <Notice tone="loading" title="Cargando las solicitudes…" />}
        {load.status === "error" && (
          <Notice
            tone="error"
            title="No pudimos cargar la bandeja"
            action={<Button variant="secondary" onClick={() => { setLoad({ status: "loading" }); setAttempt((n) => n + 1); }} icon={<RotateCw aria-hidden className="size-5" />}>Intentar de nuevo</Button>}
          />
        )}
        {load.status === "ready" && (rows.length === 0 ? (
          <div className="flex flex-col items-center gap-2 rounded-xl border border-border bg-surface p-8 text-center">
            <Inbox aria-hidden className="size-8 text-muted" />
            <p className="font-semibold">{query ? "Ninguna solicitud coincide con la búsqueda." : "No hay solicitudes en este estado."}</p>
            {filter === "received" && !query && <p className="text-sm text-muted">Estás al día. Las nuevas solicitudes llegarán aquí.</p>}
          </div>
        ) : (
          <InboxTable rows={rows} />
        ))}
      </div>
      <p className="mt-3 text-sm text-muted">Los documentos se muestran enmascarados. Al abrir una ficha queda registro de quién la vio.</p>
    </>
  );
}

function InboxTable({ rows }: { rows: InboxRow[] }) {
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-surface">
      {/* Escritorio: tabla. */}
      <table className="hidden w-full text-left lg:table">
        <caption className="sr-only">Solicitudes de la entidad</caption>
        <thead className="border-b border-border bg-background text-sm text-muted">
          <tr>
            <th scope="col" className="px-4 py-3 font-semibold">Folio</th>
            <th scope="col" className="px-4 py-3 font-semibold">Documento</th>
            <th scope="col" className="px-4 py-3 font-semibold">Apoyo pedido</th>
            <th scope="col" className="px-4 py-3 font-semibold">Comuna · Negocio</th>
            <th scope="col" className="px-4 py-3 font-semibold">Canal</th>
            <th scope="col" className="px-4 py-3 font-semibold">Esperando</th>
            <th scope="col" className="px-4 py-3 font-semibold">Estado</th>
            <th scope="col" className="px-4 py-3"><span className="sr-only">Abrir</span></th>
          </tr>
        </thead>
        <tbody className="divide-y divide-divider">
          {rows.map((r) => {
            const href = `/entidades/solicitudes/${encodeURIComponent(r.folio)}`;
            return (
              <tr key={r.folio} className="hover:bg-divider/50">
                <td className="px-4 py-3">
                  <Link href={href} className="tabular font-semibold text-primary underline-offset-4 hover:underline">{r.folio}</Link>
                </td>
                <td className="tabular px-4 py-3">{r.doc}</td>
                <td className="px-4 py-3">
                  <span className="font-semibold">{r.supportLabel}</span>
                  {r.programName && <span className="block max-w-56 truncate text-sm text-muted" title={r.programName}>{r.programName}</span>}
                </td>
                <td className="px-4 py-3">{r.comuna}<span className="block text-sm text-muted">{r.tradeLabel}</span></td>
                <td className="px-4 py-3 text-sm">{r.channelLabel}</td>
                <td className="px-4 py-3"><Waiting row={r} /></td>
                <td className="px-4 py-3"><RowStatus row={r} /></td>
                <td className="px-4 py-3 text-right">
                  <Link href={href} aria-label={`Abrir ${r.folio}`} className="inline-flex min-h-touch items-center gap-1 font-semibold text-primary">
                    Abrir <ChevronRight aria-hidden className="size-4" />
                  </Link>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {/* Móvil: lista. */}
      <ul className="divide-y divide-divider lg:hidden">
        {rows.map((r) => (
          <li key={r.folio}>
            <Link href={`/entidades/solicitudes/${encodeURIComponent(r.folio)}`} className="flex min-h-touch items-center gap-3 p-4 hover:bg-divider/50">
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap gap-x-2 font-semibold">
                  <span className="tabular">{r.folio}</span>
                  <span>{r.supportLabel}</span>
                </span>
                <span className="block text-sm text-muted"><span className="tabular">{r.doc}</span> · {r.comuna} · {r.channelLabel}</span>
                <span className="mt-1 flex flex-wrap gap-x-4 text-sm"><RowStatus row={r} /><Waiting row={r} /></span>
              </span>
              <ChevronRight aria-hidden className="size-5 text-primary" />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

function RowStatus({ row }: { row: InboxRow }) {
  const { Icon, tone } = STATUS_LOOK[row.status] ?? STATUS_LOOK.received;
  return (
    <span className={`inline-flex items-center gap-1.5 text-sm font-semibold ${tone}`}>
      <Icon aria-hidden className="size-4 shrink-0" strokeWidth={2.25} />
      {row.statusLabel}
    </span>
  );
}

function Waiting({ row }: { row: InboxRow }) {
  const open = row.status === "received" || row.status === "in_review" || row.status === "missing_evidence";
  const late = open && row.daysWaiting >= LATE_DAYS;
  return (
    <span className={`tabular inline-flex items-center gap-1 text-sm ${late ? "font-semibold text-warning" : "text-muted"}`}>
      {late && <Clock aria-hidden className="size-4" />}
      {waiting(row.daysWaiting)}
      {late && <span className="sr-only"> (lleva mucho tiempo)</span>}
    </span>
  );
}
