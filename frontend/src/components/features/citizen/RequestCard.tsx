import { RotateCcw } from "lucide-react";
import { ButtonLink } from "@/components/ui/Button";
import { Receipt } from "@/components/ui/Receipt";
import { Status } from "@/components/ui/Status";
import { Timeline } from "@/components/ui/Timeline";
import { publicStatusOf, SUPPORT_LABEL } from "@/lib/format";
import type { SupportRequest } from "@/types";

const ACTION_NEEDED: Partial<Record<SupportRequest["state"], string>> = {
  faltan_pruebas: "Te faltan pruebas. Puedes enviarlas desde el chat.",
  informacion_pendiente: "La entidad te pidió más información. Responde desde el chat.",
};

/** Solicitud en curso: estado claro, línea de tiempo y qué hacer si la entidad pide algo. */
export function RequestCard({ request }: { request: SupportRequest }) {
  const status = publicStatusOf(request.state);
  const titleId = `solicitud-${request.folio}`;
  const action = ACTION_NEEDED[request.state];

  return (
    <Receipt folio={request.folio} labelledBy={titleId}>
      <h3 id={titleId} className="text-lg font-semibold">{request.supportLabel ?? SUPPORT_LABEL[request.supportType]}</h3>
      <Status value={status} className="mt-1" />

      {status === "no_entregado" ? (
        <div className="mt-3">
          <p>
            <span className="font-semibold">Motivo: </span>
            {request.reason ?? "La entidad no explicó el motivo."}
          </p>
          <ButtonLink href="/chat/reportar" prefetch={false} variant="secondary" block className="mt-3" icon={<RotateCcw aria-hidden className="size-5" />}>
            Pedir revisión
          </ButtonLink>
        </div>
      ) : (
        <>
          <Timeline steps={request.timeline} />
          <p className="mt-2 text-sm text-muted">Revisa: {request.reviewingEntity}</p>
          {action && <p className="mt-2 rounded-lg bg-background p-3 font-semibold text-warning">{action}</p>}
        </>
      )}
    </Receipt>
  );
}
