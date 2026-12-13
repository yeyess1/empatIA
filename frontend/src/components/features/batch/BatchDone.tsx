import Link from "next/link";
import { Home, Upload } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Receipt, ReceiptRow } from "@/components/ui/Receipt";
import { Seal } from "@/components/ui/Seal";
import { formatDateTime, formatNumber } from "@/lib/format";
import type { BatchResult } from "@/types/entity";

/** Paso final · Folio de lote con sello. */
export function BatchDone({ result, onAnother }: { result: BatchResult; onAnother: () => void }) {
  return (
    <div className="max-w-xl">
      <Receipt as="section" labelledBy="lote-titulo">
        <h2 id="lote-titulo" className="font-serif text-xl font-semibold uppercase">Constancia de lote</h2>
        <dl className="mt-3">
          <ReceiptRow label="Folio" mono>{result.folio}</ReceiptRow>
          <ReceiptRow label="Fecha" mono>{formatDateTime(result.issuedAt)}</ReceiptRow>
          <ReceiptRow label="Registradas" mono>{formatNumber(result.registered)}</ReceiptRow>
          <ReceiptRow label="Excluidas" mono>{formatNumber(result.excluded)}</ReceiptRow>
        </dl>
        <div className="my-6 flex justify-center">
          <Seal stamp />
        </div>
      </Receipt>
      <p className="mt-4 text-muted">Las entregas quedaron registradas y el tablero se actualiza con este lote.</p>
      <div className="mt-4 flex flex-col gap-3 sm:flex-row">
        <Button variant="secondary" onClick={onAnother} icon={<Upload aria-hidden className="size-5" />}>Cargar otro archivo</Button>
        <Link href="/entidades/inicio" className="inline-flex min-h-touch items-center justify-center gap-2 px-4 font-semibold text-primary underline underline-offset-4">
          <Home aria-hidden className="size-5" /> Volver al inicio
        </Link>
      </div>
    </div>
  );
}
