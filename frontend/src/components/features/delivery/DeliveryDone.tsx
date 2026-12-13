import { ClipboardPlus, Home, ShieldCheck } from "lucide-react";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Receipt, ReceiptRow } from "@/components/ui/Receipt";
import { Seal } from "@/components/ui/Seal";
import { IN_KIND_TEXT } from "@/lib/delivery-catalog";
import { formatDate, formatMoney } from "@/lib/format";
import type { DeliveryReceipt } from "@/types/delivery";

export type Outcome = { kind: "created"; receipt: DeliveryReceipt } | { kind: "cancelled"; message: string };

/** Resultado: comprobante de la entrega registrada o confirmación del duplicado evitado. */
export function DeliveryDone({ outcome, onAnother, onRetry }: { outcome: Outcome; onAnother: () => void; onRetry: () => void }) {
  const actions = (
    <div className="mt-6 flex flex-col gap-3 sm:flex-row">
      <Button onClick={onAnother} icon={<ClipboardPlus aria-hidden className="size-5" />}>Registrar otra entrega</Button>
      {outcome.kind === "cancelled" && <Button variant="secondary" onClick={onRetry}>Cambiar el apoyo y reintentar</Button>}
      <ButtonLink href="/entidades/inicio" variant="quiet" icon={<Home aria-hidden className="size-5" />}>Volver al inicio</ButtonLink>
    </div>
  );

  if (outcome.kind === "cancelled") {
    return (
      <section aria-labelledby="duplicado-evitado" className="max-w-2xl">
        <div role="status" className="rounded-xl border border-border bg-surface p-5">
          <h2 id="duplicado-evitado" className="flex items-center gap-2 font-serif text-xl font-semibold">
            <ShieldCheck aria-hidden className="size-6 text-success" /> Duplicado evitado
          </h2>
          <p className="mt-2 text-muted">{outcome.message}</p>
        </div>
        {actions}
      </section>
    );
  }

  const r = outcome.receipt;
  return (
    <section aria-labelledby="entrega-registrada" className="max-w-2xl">
      <h2 id="entrega-registrada" className="font-serif text-2xl font-semibold">Entrega registrada</h2>
      <p className="mt-1 text-muted">La persona la verá en Mi espacio y podrá confirmarla o decir «No lo recibí».</p>
      <Receipt folio={r.folio} corner={<Seal variant="entregado" size="sm" stamp />} className="mt-4">
        <p className="mb-2 text-sm text-muted">{r.legalHeader}</p>
        <dl className="text-sm">
          <ReceiptRow label="Documento" mono>{r.documentMasked}</ReceiptRow>
          <ReceiptRow label="Beneficiario">{r.beneficiaryLabel}</ReceiptRow>
          <ReceiptRow label="Programa">{r.programName}</ReceiptRow>
          <ReceiptRow label="Apoyo">{r.supportLabel}</ReceiptRow>
          {r.inKind ? (
            <ReceiptRow label="Valor">{IN_KIND_TEXT}</ReceiptRow>
          ) : (
            r.amount !== null && <ReceiptRow label="Valor" mono>{formatMoney(r.amount)}</ReceiptRow>
          )}
          <ReceiptRow label="Fecha" mono>{formatDate(r.deliveredAt)}</ReceiptRow>
          <ReceiptRow label="Ubicación">{r.place}</ReceiptRow>
          {r.receiptCode && <ReceiptRow label="Comprobante" mono>{r.receiptCode}</ReceiptRow>}
          <ReceiptRow label="Base legal">{r.legalBasisLabel}</ReceiptRow>
          <ReceiptRow label="Estado">{r.statusLabel}</ReceiptRow>
          {r.justification && <ReceiptRow label="Justificación del duplicado">{r.justification}</ReceiptRow>}
        </dl>
      </Receipt>
      {actions}
    </section>
  );
}
