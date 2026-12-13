"use client";

import { useState } from "react";
import { CircleCheck, CircleX, TriangleAlert } from "lucide-react";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Receipt } from "@/components/ui/Receipt";
import { ApiError } from "@/lib/api/client";
import { formatDateTime } from "@/lib/format";
import type { DuplicateFile } from "@/types/entity";
import { CaseLoader, CaseRow } from "./CaseLoader";

/** Ficha de una alerta de posible duplicado: no revela folio, entidad ni monto de la entrega previa. */
export function DuplicateCaseView({ id }: { id: string }) {
  return (
    <CaseLoader section="Alertas" back={{ href: "/entidades/alertas", label: "Volver a Alertas" }} load={(repo) => repo.getDuplicateAlert(id)}>
      {(alert) => <DuplicateBody alert={alert} />}
    </CaseLoader>
  );
}

function DuplicateBody({ alert }: { alert: DuplicateFile }) {
  const [status, setStatus] = useState<"idle" | "sending" | "done" | "error">("idle");
  const [message, setMessage] = useState<string | null>(null);

  async function cancel() {
    setStatus("sending");
    try {
      const { repo } = await import("@/lib/data");
      setMessage(await repo.cancelDuplicate(alert.id));
      setStatus("done");
    } catch (error) {
      setMessage(error instanceof ApiError && error.status < 500 ? error.message : null);
      setStatus("error");
    }
  }

  return (
    <div className="mt-1 max-w-2xl">
      <Receipt labelledBy="alerta-titulo">
        <h1 id="alerta-titulo" className="font-serif text-2xl font-semibold">Alerta de posible duplicado</h1>
        <p className="mt-2 flex items-center gap-2 font-semibold text-warning">
          <TriangleAlert aria-hidden className="size-5" /> {alert.message}
        </p>
        <dl className="mt-3 divide-y divide-divider">
          <CaseRow label="Documento"><span className="tabular">{alert.doc}</span></CaseRow>
          <CaseRow label="Tipo de apoyo">{alert.supportLabel}</CaseRow>
          <CaseRow label="Alerta creada"><span className="tabular">{formatDateTime(alert.createdAt)}</span></CaseRow>
        </dl>
        <p className="mt-3 text-sm text-muted">
          Por privacidad no mostramos quién hizo la entrega anterior ni por cuánto. Si la entrega nueva es un error,
          cancélala: no se registra y cuenta como duplicado evitado.
        </p>
      </Receipt>

      {status === "done" ? (
        <div className="mt-4 rounded-xl border border-border bg-surface p-4" role="status">
          <p className="flex items-center gap-2 font-semibold text-success"><CircleCheck aria-hidden className="size-5" /> Alerta resuelta</p>
          <p className="mt-1">{message}</p>
          <ButtonLink href="/entidades/inicio" variant="secondary" className="mt-3">Volver a Inicio</ButtonLink>
        </div>
      ) : (
        <div className="mt-4 flex flex-col gap-3 sm:flex-row">
          <Button variant="danger" onClick={() => void cancel()} pending={status === "sending"} pendingLabel="Cancelando…" icon={<CircleX aria-hidden className="size-5" />}>
            Cancelar la entrega duplicada
          </Button>
          <ButtonLink href="/entidades/inicio" variant="secondary">Dejar pendiente</ButtonLink>
        </div>
      )}
      {status === "error" && <p role="alert" className="mt-3 font-semibold text-danger">{message ?? "No pudimos resolver la alerta. Intenta de nuevo."}</p>}
    </div>
  );
}
