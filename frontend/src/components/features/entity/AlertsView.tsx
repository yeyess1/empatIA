"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ChevronRight, CircleCheck, Flag, Hourglass, MessageSquareWarning, RotateCw, ShieldCheck, TriangleAlert } from "lucide-react";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { formatDate, formatDateTime, formatMoney } from "@/lib/format";
import { CASE_UPDATED_EVENT } from "./AssistantCards";
import { EntityPageHeader } from "./EntityPageHeader";
import type { DisputeAlert, DuplicateFile, EntityAlerts, EntitySession, ReportNotice } from "@/types/entity";

/** Plazo para responder una disputa «No lo recibí». */
const DISPUTE_DAYS = 5;

type Load = { status: "loading" } | { status: "error" } | { status: "ready"; alerts: EntityAlerts };

/** Vista 2.7 · Alertas: disputas con plazo de 5 días hábiles, posibles duplicados y avisos de reportes. */
export function AlertsView({ session }: { session: EntitySession }) {
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (session.kind !== "entidad") return;
    let active = true;
    import("@/lib/data")
      .then(({ repo }) => repo.getAlerts())
      .then((alerts) => active && setLoad({ status: "ready", alerts }))
      .catch(() => active && setLoad({ status: "error" }));
    return () => {
      active = false;
    };
  }, [attempt, session.kind]);

  useEffect(() => {
    const onUpdated = () => setAttempt((n) => n + 1);
    window.addEventListener(CASE_UPDATED_EVENT, onUpdated);
    return () => window.removeEventListener(CASE_UPDATED_EVENT, onUpdated);
  }, []);

  if (session.kind !== "entidad") {
    return (
      <>
        <EntityPageHeader session={session} section="Alertas" />
        <Notice title="Las alertas son de cada entidad">Entra con el acceso de Alcaldía o Fundación para ver sus alertas.</Notice>
      </>
    );
  }

  return (
    <>
      <EntityPageHeader session={session} section="Alertas" />
      {load.status === "loading" && <Notice tone="loading" title="Buscando tus alertas…" />}
      {load.status === "error" && (
        <Notice
          tone="error"
          title="No pudimos cargar las alertas"
          action={<Button variant="secondary" onClick={() => { setLoad({ status: "loading" }); setAttempt((n) => n + 1); }} icon={<RotateCw aria-hidden className="size-5" />}>Intentar de nuevo</Button>}
        />
      )}
      {load.status === "ready" && <AlertsBody alerts={load.alerts} />}
    </>
  );
}

function AlertsBody({ alerts }: { alerts: EntityAlerts }) {
  const { disputes, duplicates, reportNotices } = alerts;
  const urgent = disputes.filter((d) => d.overdue || d.businessDaysLeft <= 1).length;
  const nothing = disputes.length + duplicates.length + reportNotices.length === 0;

  if (nothing) {
    return (
      <div className="flex flex-col items-center gap-2 rounded-xl border border-border bg-surface p-8 text-center">
        <CircleCheck aria-hidden className="size-8 text-success" />
        <p className="font-semibold">No tienes alertas abiertas.</p>
        <p className="text-sm text-muted">Cuando alguien diga «No lo recibí» o una entrega parezca repetida, aparecerá aquí.</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-8">
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-3" aria-label="Resumen de alertas">
        <SummaryTile value={disputes.length} label="disputas por responder" note={urgent ? `${urgent} vence${urgent === 1 ? "" : "n"} pronto` : "Dentro del plazo"} warn={urgent > 0} />
        <SummaryTile value={duplicates.length} label="posibles duplicados" note="Decide si la entrega sigue" warn={duplicates.length > 0} />
        <SummaryTile value={reportNotices.reduce((n, r) => n + r.count, 0)} label="reportes sobre tus programas" note="Los revisa el equipo de EmpatIA" />
      </ul>

      <section aria-labelledby="disputas-titulo">
        <SectionTitle id="disputas-titulo" Icon={MessageSquareWarning} title="Disputas «No lo recibí»">
          La persona dice que no recibió la entrega. Tienes <strong>{DISPUTE_DAYS} días hábiles</strong> para responder con el comprobante o corregir.
        </SectionTitle>
        {disputes.length === 0 ? <Empty>No hay disputas abiertas.</Empty> : (
          <ul className="flex flex-col gap-3">
            {disputes.map((d) => <DisputeItem key={d.id} dispute={d} />)}
          </ul>
        )}
      </section>

      <section aria-labelledby="duplicados-titulo">
        <SectionTitle id="duplicados-titulo" Icon={TriangleAlert} title="Posibles duplicados">
          Estas personas ya recibieron el mismo tipo de apoyo.
        </SectionTitle>
        <p className="mb-3 flex items-start gap-2 rounded-lg bg-divider/60 px-3 py-2 text-sm">
          <ShieldCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-primary" />
          <span>Por privacidad no mostramos qué entidad hizo la otra entrega ni por cuánto. Solo que ya existe.</span>
        </p>
        {duplicates.length === 0 ? <Empty>No hay alertas de duplicado sin resolver.</Empty> : (
          <ul className="divide-y divide-divider rounded-xl border border-border bg-surface">
            {duplicates.map((d) => <DuplicateItem key={d.id} alert={d} />)}
          </ul>
        )}
      </section>

      {reportNotices.length > 0 && (
        <section aria-labelledby="reportes-titulo">
          <SectionTitle id="reportes-titulo" Icon={Flag} title="Reportes sobre tus programas">
            Para proteger a quien reporta, no mostramos el texto ni quién lo hizo.
          </SectionTitle>
          <ul className="divide-y divide-divider rounded-xl border border-border bg-surface">
            {reportNotices.map((r, i) => <NoticeItem key={`${r.programName}-${i}`} notice={r} />)}
          </ul>
        </section>
      )}
    </div>
  );
}

function SummaryTile({ value, label, note, warn = false }: { value: number; label: string; note: string; warn?: boolean }) {
  return (
    <li className="rounded-xl border border-border bg-surface p-4">
      <p className={`tabular font-serif text-3xl font-semibold ${warn && value > 0 ? "text-warning" : "text-foreground"}`}>{value}</p>
      <p className="font-semibold">{label}</p>
      <p className="text-sm text-muted">{note}</p>
    </li>
  );
}

function SectionTitle({ id, Icon, title, children }: { id: string; Icon: typeof Flag; title: string; children: React.ReactNode }) {
  return (
    <div className="mb-3">
      <h2 id={id} className="flex items-center gap-2 font-serif text-xl font-semibold">
        <Icon aria-hidden className="size-5 text-warning" /> {title}
      </h2>
      <p className="text-sm text-muted">{children}</p>
    </div>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-xl border border-dashed border-border bg-surface p-4 text-sm text-muted">{children}</p>;
}

function DisputeItem({ dispute: d }: { dispute: DisputeAlert }) {
  const used = Math.min(DISPUTE_DAYS, Math.max(0, DISPUTE_DAYS - d.businessDaysLeft));
  const urgent = d.overdue || d.businessDaysLeft <= 1;
  const deadline = d.overdue
    ? `Venció hace ${Math.abs(d.businessDaysLeft)} ${Math.abs(d.businessDaysLeft) === 1 ? "día hábil" : "días hábiles"}`
    : d.businessDaysLeft === 0
      ? "Vence hoy"
      : `Quedan ${d.businessDaysLeft} ${d.businessDaysLeft === 1 ? "día hábil" : "días hábiles"}`;

  return (
    <li className={`rounded-xl border bg-surface p-4 ${urgent ? "border-warning shadow-[inset_3px_0_0_var(--warning)]" : "border-border"}`}>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_16rem_auto] lg:items-center">
        <div className="min-w-0">
          <p className="flex flex-wrap gap-x-2 font-semibold">
            <span className="tabular">{d.deliveryFolio}</span>
            <span>{d.supportLabel}{d.amount !== undefined && <> · <span className="tabular">{formatMoney(d.amount)}</span></>}</span>
          </p>
          <p className="text-sm text-muted">
            <span className="tabular">{d.doc}</span> · {d.place} · entregado el <span className="tabular">{formatDate(d.deliveredAt)}</span>
          </p>
          <p className="mt-1 text-sm">{d.citizenComment ? `«${d.citizenComment}»` : "Sin comentario de la persona."}</p>
        </div>

        <div>
          <p className={`flex items-center gap-1.5 text-sm font-semibold ${urgent ? "text-warning" : "text-primary"}`}>
            <Hourglass aria-hidden className="size-4" /> {deadline}
          </p>
          {/* 5 casillas = 5 días hábiles; las llenas ya pasaron. */}
          <div className="mt-1.5 flex gap-1" aria-hidden>
            {Array.from({ length: DISPUTE_DAYS }, (_, i) => (
              <span key={i} className={`h-1.5 flex-1 rounded-full ${i < used ? (urgent ? "bg-warning" : "bg-primary") : "bg-divider"}`} />
            ))}
          </div>
          <p className="tabular mt-1 text-xs text-muted">Hasta el {formatDateTime(d.dueAt)}</p>
        </div>

        <ButtonLink href={`/entidades/disputas/${encodeURIComponent(d.id)}`} variant={urgent ? "primary" : "secondary"} icon={<ChevronRight aria-hidden className="size-5" />}>
          Responder
        </ButtonLink>
      </div>
      {d.overdue && <p className="mt-2 text-sm text-muted">El plazo venció: el equipo de EmpatIA revisa el caso, pero aún puedes responder.</p>}
    </li>
  );
}

function DuplicateItem({ alert: a }: { alert: DuplicateFile }) {
  return (
    <li>
      <Link href={`/entidades/alertas/${encodeURIComponent(a.id)}`} className="flex min-h-touch items-center gap-3 p-4 hover:bg-divider/50">
        <TriangleAlert aria-hidden className="size-5 shrink-0 text-warning" />
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap gap-x-2 font-semibold">
            <span className="tabular">{a.doc}</span>
            <span>{a.supportLabel}</span>
          </span>
          <span className="block text-sm text-muted">{a.message} · <span className="tabular">{formatDateTime(a.createdAt)}</span></span>
        </span>
        <span className="inline-flex items-center gap-1 text-sm font-semibold text-primary">
          Revisar <ChevronRight aria-hidden className="size-4" />
        </span>
      </Link>
    </li>
  );
}

function NoticeItem({ notice: r }: { notice: ReportNotice }) {
  return (
    <li className="flex items-center gap-3 p-4">
      <Flag aria-hidden className="size-5 shrink-0 text-muted" />
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{r.programName ?? "Programa sin nombre"}</span>
        <span className="block text-sm text-muted">{r.message}</span>
      </span>
      <span className="tabular rounded-md bg-divider px-2 text-sm">{r.count}</span>
    </li>
  );
}
