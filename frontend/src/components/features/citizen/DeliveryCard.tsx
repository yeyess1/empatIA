"use client";

import Link from "next/link";
import { useState } from "react";
import { Check, MessageSquareText } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Receipt } from "@/components/ui/Receipt";
import { Seal } from "@/components/ui/Seal";
import { Status } from "@/components/ui/Status";
import { formatDate, formatMoney, SUPPORT_LABEL } from "@/lib/format";
import { saveSessionValue, STORAGE_KEYS } from "@/lib/session";
import type { Delivery } from "@/types";
import { DeliveryHistory } from "./DeliveryHistory";

interface DeliveryCardProps {
  delivery: Delivery;
  onDispute: (folio: string) => Promise<string>; // devuelve el folio del reporte
  onConfirm: (folio: string) => Promise<void>; // «Sí lo recibí» (CU-C05)
}

/** Apoyo entregado: tipo, valor, entidad, fecha, «Recibido» y los botones «Sí lo recibí» / «No lo recibí». */
export function DeliveryCard({ delivery, onDispute, onConfirm }: DeliveryCardProps) {
  const [pending, setPending] = useState<"confirm" | "dispute" | null>(null);
  const [reportFolio, setReportFolio] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const disputed = delivery.state === "en_disputa";
  const confirmed = delivery.state === "confirmada";
  const titleId = `entrega-${delivery.folio}`;

  async function run(kind: "confirm" | "dispute") {
    setPending(kind);
    setFailed(false);
    try {
      if (kind === "dispute") setReportFolio(await onDispute(delivery.folio));
      else await onConfirm(delivery.folio);
    } catch {
      setFailed(true);
    } finally {
      setPending(null);
    }
  }

  return (
    <Receipt folio={delivery.folio} corner={<Seal variant="entregado" size="sm" />} labelledBy={titleId}>
      <h3 id={titleId} className="text-lg font-semibold">{delivery.supportLabel ?? SUPPORT_LABEL[delivery.supportType]}</h3>
      {delivery.inKind || !delivery.amount ? (
        <p className="mt-1 text-xl font-semibold">{delivery.inKind ? "En especie · sin valor estimado" : "Sin valor registrado"}</p>
      ) : (
        <p className="tabular mt-1 text-3xl">{formatMoney(delivery.amount)}</p>
      )}
      <p className="mt-1 text-muted">{delivery.entity}</p>
      <div className="mt-2 flex items-center justify-between gap-3">
        <span className="tabular">{formatDate(delivery.date)}</span>
        <Status value={disputed ? "en_disputa" : "recibido"} />
      </div>
      <DeliveryHistory delivery={delivery} />

      {disputed ? (
        <div className="mt-4 rounded-lg border border-border bg-background p-3" role="status">
          <p className="font-semibold">Avisamos a la entidad que no lo recibiste.</p>
          {reportFolio && (
            <p className="mt-1">
              Tu reporte: <span className="tabular">{reportFolio}</span>
            </p>
          )}
          <Link
            href="/chat/reportar"
            prefetch={false}
            onClick={() => {
              saveSessionValue(STORAGE_KEYS.disputedDelivery, delivery.folio);
              saveSessionValue(STORAGE_KEYS.disputedReport, reportFolio);
            }}
            className="mt-2 inline-flex min-h-touch items-center gap-2 font-semibold text-primary underline underline-offset-4"
          >
            <MessageSquareText aria-hidden className="size-5" />
            <span>Contar más en el chat</span>
          </Link>
        </div>
      ) : (
        <>
          {confirmed ? (
            <p className="mt-4 flex items-center gap-2 font-semibold text-success" role="status">
              <Check aria-hidden className="size-5" /> Confirmaste que lo recibiste.
            </p>
          ) : (
            <Button block className="mt-4" pending={pending === "confirm"} pendingLabel="Confirmando…" disabled={pending !== null} onClick={() => void run("confirm")}>
              Sí lo recibí
            </Button>
          )}
          <Button variant="secondary" block className="mt-3" pending={pending === "dispute"} pendingLabel="Enviando aviso…" disabled={pending !== null} onClick={() => void run("dispute")}>
            No lo recibí
          </Button>
          {failed && (
            <p role="alert" className="mt-2 text-sm font-semibold text-danger">
              No pudimos enviar tu respuesta. Intenta de nuevo.
            </p>
          )}
        </>
      )}
    </Receipt>
  );
}
