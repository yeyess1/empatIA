"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { CalendarClock, ChevronDown, ChevronRight, Clock, TriangleAlert } from "lucide-react";
import { formatDate } from "@/lib/format";
import type { AttentionItem, EntitySession } from "@/types/entity";
import { LazyPanel } from "./LazyPanel";

const TAG_ICON = { solicitudes: Clock, duplicados: TriangleAlert, disputas: TriangleAlert, convenio: CalendarClock, vencimiento: CalendarClock };

/** Fila de «Necesitan tu atención»: al tocarla despliega los casos; cada caso abre su ficha. */
export function AttentionRow({ item, session }: { item: AttentionItem; session: EntitySession }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const Icon = TAG_ICON[item.kind];
  const tone = item.tone === "warning" ? "text-warning" : "text-primary";

  return (
    <li>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((o) => !o)}
        className="flex w-full flex-col gap-2 p-4 text-left hover:bg-divider/50 sm:flex-row sm:items-center"
      >
        <span className="flex flex-1 items-center gap-2 font-semibold">
          <Icon aria-hidden className={`size-5 shrink-0 ${tone}`} />
          <span>{item.count !== undefined && <span className="tabular">{item.count} </span>}{item.text}</span>
        </span>
        <span className={`inline-flex items-center gap-1 text-sm font-semibold ${tone}`}>
          <Icon aria-hidden className="size-4" /> {item.tag}
        </span>
        <span className="inline-flex min-h-touch items-center gap-1 text-sm font-semibold text-primary sm:ml-4">
          {open ? "Ocultar" : item.actionLabel}
          <ChevronDown aria-hidden className={`size-4 transition-transform motion-reduce:transition-none ${open ? "rotate-180" : ""}`} />
        </span>
      </button>
      {open && (
        <div id={panelId} className="border-t border-divider bg-background px-4 pb-3">
          {item.kind === "convenio" || item.kind === "vencimiento" ? <AgreementDetail session={session} /> : (
            <LazyPanel load={(repo) => repo.getAttentionCases(item.kind)} loadingText="Buscando los casos…">
              {(cases) =>
                cases.length === 0 ? (
                  <p className="py-2 text-sm text-muted">No quedan casos pendientes aquí.</p>
                ) : (
                  <ul className="divide-y divide-divider">
                    {cases.map((c) => (
                      <li key={c.id}>
                        <Link href={c.href} className="flex min-h-touch items-center gap-3 py-2 hover:underline">
                          <span className="min-w-0 flex-1">
                            <span className="flex flex-wrap gap-x-2 font-semibold">
                              <span className="tabular">{c.folio}</span>
                              <span>{c.title}</span>
                            </span>
                            <span className="block text-sm text-muted">
                              <span className="tabular">{c.doc}</span> · {c.detail}
                            </span>
                          </span>
                          <span className="inline-flex items-center gap-1 text-sm font-semibold text-primary">
                            Abrir <ChevronRight aria-hidden className="size-4" />
                          </span>
                        </Link>
                      </li>
                    ))}
                    {item.count !== undefined && item.count > cases.length && (
                      <li className="py-2 text-sm text-muted">
                        Mostramos <span className="tabular">{cases.length}</span> de <span className="tabular">{item.count}</span>, empezando por los más antiguos.
                      </li>
                    )}
                  </ul>
                )
              }
            </LazyPanel>
          )}
        </div>
      )}
    </li>
  );
}

function AgreementDetail({ session }: { session: EntitySession }) {
  if (!session.agreement) return <p className="py-2 text-sm text-muted">Tu entidad no tiene un convenio registrado.</p>;
  return (
    <dl className="grid gap-x-6 gap-y-1 py-2 text-sm sm:grid-cols-[auto_1fr]">
      <dt className="text-muted">Convenio</dt>
      <dd className="tabular">N.° {session.agreement.number}</dd>
      {session.onBehalfOf && (
        <>
          <dt className="text-muted">Encargo</dt>
          <dd>{session.onBehalfOf}</dd>
        </>
      )}
      <dt className="text-muted">Vigente hasta</dt>
      <dd className="tabular">{formatDate(session.agreement.validUntil)}</dd>
      <dt className="text-muted">Qué hacer</dt>
      <dd>Pide la prórroga a la entidad pública antes del vencimiento para seguir registrando entregas.</dd>
    </dl>
  );
}
