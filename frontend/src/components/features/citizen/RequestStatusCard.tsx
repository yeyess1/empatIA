import { CircleCheck, CircleX, Clock } from "lucide-react";
import type { ReactNode } from "react";
import { Receipt } from "@/components/ui/Receipt";
import { Timeline } from "@/components/ui/Timeline";
import { formatDateTime, SUPPORT_LABEL } from "@/lib/format";
import type { RequestState, SupportRequest } from "@/types";

type Tone = "ok" | "wait" | "no";

/** Estado de la solicitud → badge. Colores sólidos con texto blanco (contraste ≥ 5:1). */
const BADGE: Record<RequestState, { tone: Tone; label: string }> = {
  aprobada: { tone: "ok", label: "Aprobado" },
  entregada: { tone: "ok", label: "Entregado" },
  recibida: { tone: "wait", label: "Recibido" },
  en_revision: { tone: "wait", label: "En revisión" },
  informacion_pendiente: { tone: "wait", label: "Falta información" },
  faltan_pruebas: { tone: "wait", label: "Faltan pruebas" },
  rechazada: { tone: "no", label: "Rechazado" },
  cancelada: { tone: "no", label: "Cancelado" },
};

const TONE_CLASS: Record<Tone, string> = {
  ok: "bg-success text-white",
  wait: "bg-warning text-white",
  no: "bg-danger text-white",
};

const TONE_ICON: Record<Tone, ReactNode> = {
  ok: <CircleCheck aria-hidden className="size-4" />,
  wait: <Clock aria-hidden className="size-4" />,
  no: <CircleX aria-hidden className="size-4" />,
};

/** Qué significa el estado, en una frase. */
const MEANING: Partial<Record<RequestState, string>> = {
  aprobada: "La entidad aprobó tu solicitud. Te avisamos por celular cuando se entregue.",
  entregada: "El apoyo ya se entregó. Revisa la entrega en esta misma página.",
  recibida: "Recibimos tu solicitud. La entidad la va a revisar.",
  en_revision: "La entidad está revisando tu solicitud.",
  informacion_pendiente: "La entidad necesita más información. Te va a contactar por celular.",
  faltan_pruebas: "Faltan pruebas para revisar tu solicitud.",
  rechazada: "La entidad no aprobó tu solicitud.",
  cancelada: "Esta solicitud se canceló.",
};

export function RequestBadge({ state }: { state: RequestState }) {
  const { tone, label } = BADGE[state] ?? BADGE.recibida;
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-sm font-bold tracking-wide uppercase ${TONE_CLASS[tone]}`}
    >
      {TONE_ICON[tone]}
      {label}
    </span>
  );
}

/** Solicitud de apoyo en Mi espacio: badge de estado, fecha de actualización, beneficio y motivo. */
export function RequestStatusCard({ request }: { request: SupportRequest }) {
  const titleId = `solicitud-${request.folio}`;
  const benefit = request.supportLabel ?? SUPPORT_LABEL[request.supportType];
  const approved = request.state === "aprobada" || request.state === "entregada";
  const showReason = request.reason && (BADGE[request.state]?.tone ?? "wait") !== "ok";

  return (
    <Receipt folio={request.folio} labelledBy={titleId}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 id={titleId} className="text-lg font-semibold">{benefit}</h3>
        <RequestBadge state={request.state} />
      </div>
      <p className="mt-1">{MEANING[request.state]}</p>

      <dl className="mt-3 flex flex-col gap-1 text-sm">
        <div className="flex flex-wrap gap-x-2">
          <dt className="text-muted">Actualizado:</dt>
          <dd className="tabular font-semibold">{formatDateTime(request.updatedAt ?? request.createdAt)}</dd>
        </div>
        {approved && (
          <div className="flex flex-wrap gap-x-2">
            <dt className="text-muted">Beneficio aprobado:</dt>
            <dd className="font-semibold">{benefit} · {request.reviewingEntity}</dd>
          </div>
        )}
        {!approved && (
          <div className="flex flex-wrap gap-x-2">
            <dt className="text-muted">Entidad que revisa:</dt>
            <dd>{request.reviewingEntity}</dd>
          </div>
        )}
        {request.desiredBenefit && (
          <div className="flex flex-wrap gap-x-2">
            <dt className="text-muted">Beneficio que pediste:</dt>
            <dd>{request.desiredBenefit}</dd>
          </div>
        )}
      </dl>

      {showReason && (
        <p className="mt-3 rounded-lg border border-border bg-background p-3">
          <span className="font-semibold">Motivo: </span>
          {request.reason}
        </p>
      )}

      <Timeline steps={request.timeline} />
    </Receipt>
  );
}
