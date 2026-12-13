import { Receipt, ReceiptRow } from "@/components/ui/Receipt";
import { Seal } from "@/components/ui/Seal";
import { formatDateTime, maskDocument } from "@/lib/format";
import type { Certificate } from "@/types";

const HEADINGS: Record<Certificate["kind"], { title: string; item: string }> = {
  solicitud: { title: "Constancia de solicitud", item: "Apoyo" },
  registro: { title: "Constancia de registro", item: "Negocio" },
  reporte: { title: "Constancia de reporte", item: "Reporte" },
  lote: { title: "Constancia de lote", item: "Lote" },
};

/** Vista 1.4 · El comprobante con folio, fecha, cédula enmascarada y el sello lacre. */
export function CertificateCard({ certificate, stamp = false }: { certificate: Certificate; stamp?: boolean }) {
  const heading = HEADINGS[certificate.kind];
  return (
    <Receipt as="section" labelledBy="constancia-titulo">
      <h1 id="constancia-titulo" className="font-serif text-xl font-semibold tracking-wide uppercase">
        {heading.title}
      </h1>
      <dl className="mt-3">
        <ReceiptRow label="Folio" mono>{certificate.folio}</ReceiptRow>
        <ReceiptRow label="Fecha" mono>{formatDateTime(certificate.issuedAt)}</ReceiptRow>
        {certificate.docType && certificate.last4 && (
          <ReceiptRow label={certificate.docType} mono>{maskDocument(certificate.docType, certificate.last4).slice(certificate.docType.length + 1)}</ReceiptRow>
        )}
        <ReceiptRow label={heading.item}>{certificate.title}</ReceiptRow>
      </dl>
      <div className="my-6 flex justify-center">
        <Seal variant="constancia" stamp={stamp} />
      </div>
    </Receipt>
  );
}
