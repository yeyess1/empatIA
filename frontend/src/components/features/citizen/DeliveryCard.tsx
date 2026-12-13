"use client";

import Link from "next/link";
import { useState } from "react";
import { MessageSquareText } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Receipt } from "@/components/ui/Receipt";
import { Seal } from "@/components/ui/Seal";
import { Status } from "@/components/ui/Status";
import { formatDate, formatMoney, SUPPORT_LABEL } from "@/lib/format";
import { saveSessionValue, STORAGE_KEYS } from "@/lib/session";
import type { Delivery } from "@/types";

interface DeliveryCardProps {
  delivery: Delivery;
  onDispute: (folio: string) => Promise<string>; // devuelve el folio del reporte
}

/** Apoyo entregado: tipo, valor, entidad, fecha, «Recibido» y el botón «No lo recibí». */
export function DeliveryCard({ delivery, onDispute }: DeliveryCardProps) {
  const [pending, setPending] = useState(false);
  const [reportFolio, setReportFolio] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const disputed = delivery.state === "en_disputa";
  const titleId = `entrega-${delivery.folio}`;

  async function dispute() {
    setPending(true);
    setFailed(false);
    try {
      setReportFolio(await onDispute(delivery.folio));
    } catch {
      setFailed(true);
    } finally {
      setPending(false);
    }
  }

  return (
    <Receipt folio={delivery.folio} corner={<Seal variant="entregado" size="sm" />} labelledBy={titleId}>
      <h3 id={titleId} className="text-lg font-semibold">{SUPPORT_LABEL[delivery.supportType]}</h3>
      <p className="tabular mt-1 text-3xl">{formatMoney(delivery.amount)}</p>
      <p className="mt-1 text-muted">{delivery.entity}</p>
      <div className="mt-2 flex items-center justify-between gap-3">
        <span className="tabular">{formatDate(delivery.date)}</span>
        <Status value={disputed ? "en_disputa" : "recibido"} />
      </div>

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
            onClick={() => saveSessionValue(STORAGE_KEYS.disputedDelivery, delivery.folio)}
            className="mt-2 inline-flex min-h-touch items-center gap-2 font-semibold text-primary underline underline-offset-4"
          >
            <MessageSquareText aria-hidden className="size-5" />
            <span>Contar más en el chat</span>
          </Link>
        </div>
      ) : (
        <>
          <Button variant="secondary" block className="mt-4" pending={pending} pendingLabel="Enviando aviso…" onClick={dispute}>
            No lo recibí
          </Button>
          {failed && (
            <p role="alert" className="mt-2 text-sm font-semibold text-danger">
              No pudimos enviar el aviso. Intenta de nuevo.
            </p>
          )}
        </>
      )}
    </Receipt>
  );
}
