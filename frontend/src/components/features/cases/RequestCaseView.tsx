"use client";

import { CircleCheck, CircleHelp, TriangleAlert } from "lucide-react";
import { Receipt } from "@/components/ui/Receipt";
import { formatDateTime, formatMoney } from "@/lib/format";
import type { ChatTraceStep, RequestFile } from "@/types/entity";
import { CaseLoader, CaseRow } from "./CaseLoader";
import { ReviewForm } from "./ReviewForm";

/** Vista 2.5 · Ficha de la solicitud: datos, verificaciones, relato y formulario de decisión. */
export function RequestCaseView({ folio }: { folio: string }) {
  return (
    <CaseLoader section="Solicitudes" back={{ href: "/entidades/solicitudes", label: "Volver a Solicitudes" }} load={(repo) => repo.getRequestFile(folio)}>
      {(file, reload) => <RequestFileBody file={file} onDecided={reload} />}
    </CaseLoader>
  );
}

function RequestFileBody({ file, onDecided }: { file: RequestFile; onDecided: () => void }) {
  return (
    <div className="mt-1 grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
      <div className="flex flex-col gap-6">
        <Receipt folio={file.folio} labelledBy="ficha-titulo">
          <h1 id="ficha-titulo" className="font-serif text-2xl font-semibold">Solicitud de {file.supportLabel.toLowerCase()}</h1>
          <p className="mt-1 font-semibold text-primary">{file.decided ?? file.statusLabel}</p>
          <dl className="mt-3 divide-y divide-divider">
            <CaseRow label="Documento"><span className="tabular">{file.doc}</span></CaseRow>
            <CaseRow label="Dónde">{file.place}</CaseRow>
            <CaseRow label="Programa">{file.programName ?? "Sin programa asignado"}</CaseRow>
            {file.desiredBenefit && <CaseRow label="Beneficio deseado">{file.desiredBenefit}</CaseRow>}
            {file.suggestedAmount !== undefined && <CaseRow label="Monto por persona"><span className="tabular">{formatMoney(file.suggestedAmount)}</span></CaseRow>}
            <CaseRow label="Llegó por">{file.channelLabel}</CaseRow>
            <CaseRow label="Fecha"><span className="tabular">{formatDateTime(file.createdAt)}</span> · {file.daysWaiting === 0 ? "hoy" : `${file.daysWaiting} días esperando`}</CaseRow>
          </dl>
        </Receipt>

        <section aria-labelledby="negocio-titulo" className="rounded-xl border border-border bg-surface p-4">
          <h2 id="negocio-titulo" className="font-semibold">Negocio registrado</h2>
          <dl className="mt-1 divide-y divide-divider">
            {file.business.map((row) => <CaseRow key={row.label} label={row.label}>{row.value}</CaseRow>)}
          </dl>
        </section>

        <section aria-labelledby="verificaciones-titulo" className="rounded-xl border border-border bg-surface p-4">
          <h2 id="verificaciones-titulo" className="font-semibold">Verificaciones automáticas</h2>
          <ul className="mt-2 flex flex-col gap-2">
            {file.checks.map((check) => <CheckLine key={check.label} {...check} />)}
          </ul>
        </section>

        <section aria-labelledby="relato-titulo" className="rounded-xl border border-border bg-surface p-4">
          <h2 id="relato-titulo" className="font-semibold">Relato de la persona</h2>
          <p className="mt-1 text-sm text-muted">Tal cual lo escribió. Nadie lo reescribe.</p>
          <blockquote className="mt-2 border-l-4 border-divider pl-3">{file.narrative ? `«${file.narrative}»` : "La persona no dejó relato."}</blockquote>
        </section>

        {file.chatTrace && file.chatTrace.length > 0 && <ChatTraceSection steps={file.chatTrace} />}
      </div>

      <ReviewForm file={file} onDecided={onDecided} />
    </div>
  );
}

function CheckLine({ label, ok }: { label: string; ok: boolean | null }) {
  const [Icon, word, tone] =
    ok === true ? [CircleCheck, "Cumple", "text-success"] : ok === false ? [TriangleAlert, "Revisar", "text-warning"] : [CircleHelp, "Sin datos", "text-muted"];
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <span className={`inline-flex w-28 items-center gap-1 text-sm font-semibold ${tone}`}>
        <Icon aria-hidden className="size-4" /> {word}
      </span>
      <span>{label}</span>
    </li>
  );
}

/** Traza del agente del chat: qué dijo la persona (redactado) y qué decidió el grafo en cada turno. */
function ChatTraceSection({ steps }: { steps: ChatTraceStep[] }) {
  return (
    <section aria-labelledby="traza-titulo" className="rounded-xl border border-border bg-surface p-4">
      <details>
        <summary className="flex min-h-touch cursor-pointer items-center font-semibold text-primary">
          <span id="traza-titulo">Ver conversación del chat · {steps.length} {steps.length === 1 ? "turno" : "turnos"}</span>
        </summary>
        <p className="mt-1 text-sm text-muted">
          Traza del agente: lo que escribió la persona (sin datos personales) y cómo lo interpretó el sistema en cada paso.
        </p>
        <ol className="mt-3 flex flex-col gap-3">
          {steps.map((step) => (
            <li key={step.turn} className="border-l-4 border-divider pl-3">
              <p className="text-sm text-muted">
                Turno {step.turn}
                {step.latencyMs != null && ` · ${(step.latencyMs / 1000).toLocaleString("es-CO", { maximumFractionDigits: 1 })} s`}
                {step.model && ` · ${step.model}`}
              </p>
              {step.userText && <p className="mt-1">«{step.userText}»</p>}
              {step.events.length > 0 && (
                <ul className="mt-1 flex flex-col gap-1">
                  {step.events.map((event, i) => (
                    <li key={i} className="flex items-start gap-2 text-sm">
                      <SourceTag event={event} />
                      <span className="break-words">{eventText(event)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ol>
      </details>
    </section>
  );
}

/** La traza llega como «fuente: detalle»; la fuente se muestra como etiqueta. */
function eventSource(event: string): string {
  return event.split(":", 1)[0].trim().toLowerCase();
}

function eventText(event: string): string {
  const i = event.indexOf(":");
  return i >= 0 ? event.slice(i + 1).trim() : event;
}

function SourceTag({ event }: { event: string }) {
  const source = eventSource(event);
  const label = source === "modelo" ? "IA (Gemini)" : source === "reglas" ? "Reglas" : source === "guardia" ? "Seguridad" : "Sistema";
  return (
    <span className="shrink-0 rounded border border-border px-1.5 py-0.5 text-xs font-semibold">{label}</span>
  );
}
