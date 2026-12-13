import { Receipt, ReceiptRow } from "@/components/ui/Receipt";
import { formatDate, formatMoney } from "@/lib/format";
import { BENEFICIARY_KINDS, DETAIL_FIELDS, digitsOnly, IN_KIND_TEXT, maskDoc, supportText, TRANSFER_MEDIUM_LABELS, ZONES } from "@/lib/delivery-catalog";
import type { DeliveryContext, DeliveryDraft } from "@/types/delivery";

/** Resumen vivo de la entrega (columna derecha en escritorio y paso de revisión). */
export function DeliverySummary({ draft, ctx, title = "Resumen de la entrega" }: { draft: DeliveryDraft; ctx: DeliveryContext; title?: string }) {
  const program = ctx.programs.find((p) => p.id === draft.programId);
  const muni = ctx.municipalities.find((m) => m.code === draft.municipalityCode);
  const comuna = muni?.comunas.find((c) => c.id === draft.comunaId)?.name;
  const zone = ZONES.find((z) => z.value === draft.zone)?.label;
  const amount = Number(digitsOnly(draft.amount));
  const doc = draft.docNumber.trim();
  const details = ((draft.supportType && DETAIL_FIELDS[draft.supportType]) || []).filter(
    (f) => !f.hideInSummary && draft.details[f.key]?.trim(),
  );
  const place = [muni?.name, zone, comuna, draft.neighborhood.trim()].filter(Boolean).join(" · ");

  return (
    <Receipt as="section" labelledBy="resumen-entrega">
      <h2 id="resumen-entrega" className="mb-2 font-semibold">{title}</h2>
      <dl className="text-sm">
        <ReceiptRow label="Programa">{program?.name ?? "—"}</ReceiptRow>
        <ReceiptRow label="Beneficiario">{BENEFICIARY_KINDS.find((b) => b.value === draft.beneficiaryKind)?.label}</ReceiptRow>
        <ReceiptRow label="Documento" mono>{doc ? maskDoc(draft.docType, doc) : "—"}</ReceiptRow>
        <ReceiptRow label="Apoyo">{supportText(draft.supportType, draft.details)}</ReceiptRow>
        {draft.inKind ? (
          <ReceiptRow label="Valor">{IN_KIND_TEXT}</ReceiptRow>
        ) : (
          <ReceiptRow label="Valor" mono>{draft.supportType && amount ? formatMoney(amount) : "—"}</ReceiptRow>
        )}
        {details.map((f) => (
          <ReceiptRow key={f.key} label={f.summaryLabel ?? f.label} mono={f.kind === "money" || f.kind === "number"}>
            {f.key === "medium" ? TRANSFER_MEDIUM_LABELS[draft.details[f.key]] : f.kind === "money" ? formatMoney(Number(draft.details[f.key])) : draft.details[f.key]}
          </ReceiptRow>
        ))}
        <ReceiptRow label="Fecha" mono>{draft.deliveredAt ? formatDate(draft.deliveredAt) : "—"}</ReceiptRow>
        {draft.receiptCode.trim() && <ReceiptRow label="Comprobante" mono>{draft.receiptCode.trim()}</ReceiptRow>}
        <ReceiptRow label="Ubicación">{place || "—"}</ReceiptRow>
        <ReceiptRow label="Base legal">{ctx.legalBasisLabel ?? "—"}</ReceiptRow>
      </dl>
    </Receipt>
  );
}
