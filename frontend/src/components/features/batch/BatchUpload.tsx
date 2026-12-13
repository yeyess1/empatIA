"use client";

import { useState } from "react";
import { ArrowLeft, ArrowRight, Download, FileSpreadsheet, Upload } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { Steps } from "@/components/ui/Steps";
import { ApiError } from "@/lib/api/client";
import type { BatchField, BatchPreview, BatchResult, DuplicateDecision } from "@/types/entity";
import { BatchColumns, duplicatedFields } from "./BatchColumns";
import { BatchDone } from "./BatchDone";
import { BatchReview, type Decision } from "./BatchReview";
import { downloadTemplate, readCsvHeaders } from "./csv";

const TITLES = ["Sube tu archivo", "Relaciona las columnas", "Revisa y decide", "Lote registrado"];
const DEMO_FILE = "demo_pereira_lote.csv";

/** Vista 2.4 · Carga masiva (CSV o Excel), con revisión de errores y duplicados antes de registrar. */
export function BatchUpload() {
  const [step, setStep] = useState(1);
  const [preview, setPreview] = useState<BatchPreview | null>(null);
  const [decisions, setDecisions] = useState<Record<number, Decision | undefined>>({});
  const [result, setResult] = useState<BatchResult | null>(null);
  const [pending, setPending] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [showMissing, setShowMissing] = useState(false);

  async function load(name: string, file?: File) {
    setProblem(null);
    if (file && !/\.(csv|xlsx)$/i.test(file.name)) return setProblem("Sube un archivo .csv o .xlsx.");
    setPending(true);
    try {
      const headers = file ? await readCsvHeaders(file) : undefined;
      const { repo } = await import("@/lib/data");
      setPreview(await repo.previewBatch({ name, headers, file }));
      setStep(2);
    } catch (error) {
      setProblem(error instanceof ApiError ? error.message : "No pudimos leer el archivo. Intenta de nuevo.");
    } finally {
      setPending(false);
    }
  }

  async function confirm() {
    if (!preview) return;
    const list = preview.duplicates.map((d) => ({ row: d.row, decision: decisions[d.row] }));
    const incomplete = list.some(({ decision }) => !decision || (decision.action === "registrar" && decision.justification.trim().length < 10));
    if (incomplete) return setShowMissing(true);
    setPending(true);
    try {
      const final: DuplicateDecision[] = list.map(({ row, decision }) =>
        decision!.action === "excluir" ? { row, action: "excluir" } : { row, action: "registrar", justification: decision!.justification.trim() },
      );
      const { repo } = await import("@/lib/data");
      setResult(await repo.confirmBatch(preview.batchId, final));
      setStep(4);
    } catch (error) {
      setProblem(error instanceof ApiError ? error.message : "No pudimos registrar el lote. Intenta de nuevo.");
    } finally {
      setPending(false);
    }
  }

  const repeated = preview ? duplicatedFields(preview.columns) : [];
  const setColumn = (index: number, field: BatchField) =>
    setPreview((p) => p && { ...p, columns: p.columns.map((c, i) => (i === index ? { ...c, suggested: field } : c)) });

  return (
    <div className="flex flex-col gap-6">
      <Steps current={step} total={4} title={TITLES[step - 1]} />
      {problem && <Notice tone="error" title={problem} />}

      {step === 1 && (
        <div className="grid gap-4 lg:grid-cols-2">
          <section className="rounded-xl border border-border bg-surface p-5">
            <h2 className="font-semibold">1. Descarga la plantilla</h2>
            <p className="mt-1 text-sm text-muted">Columnas en orden: documento, tipo de apoyo, valor, fecha, municipio, zona, comuna y programa.</p>
            <Button variant="secondary" className="mt-4" onClick={downloadTemplate} icon={<Download aria-hidden className="size-5" />}>Descargar plantilla</Button>
          </section>
          <section className="rounded-xl border border-border bg-surface p-5">
            <h2 className="font-semibold">2. Sube tu archivo</h2>
            <p className="mt-1 text-sm text-muted">.csv o .xlsx, hasta 5.000 filas. Las cédulas se leen como texto.</p>
            <label className="mt-4 flex min-h-touch cursor-pointer items-center justify-center gap-2 rounded-lg border-2 border-dashed border-field px-4 py-6 font-semibold text-primary has-focus-visible:outline-3 has-focus-visible:outline-focus">
              <Upload aria-hidden className="size-5" />
              <span>Elegir archivo</span>
              <input type="file" accept=".csv,.xlsx" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) void load(f.name, f); }} />
            </label>
            <Button variant="quiet" className="mt-2" pending={pending} pendingLabel="Leyendo…" onClick={() => void load(DEMO_FILE)} icon={<FileSpreadsheet aria-hidden className="size-5" />}>
              Usar el archivo de ejemplo ({DEMO_FILE})
            </Button>
          </section>
        </div>
      )}

      {step === 2 && preview && (
        <>
          <p>Tu archivo trae otros nombres de columna. Revisa la relación que sugerimos.</p>
          <BatchColumns columns={preview.columns} onChange={setColumn} duplicated={repeated} />
          <Nav onBack={() => setStep(1)} onNext={() => setStep(3)} nextLabel="Validar filas" disabled={repeated.length > 0} />
        </>
      )}

      {step === 3 && preview && (
        <>
          <BatchReview preview={preview} decisions={decisions} onDecide={(row, d) => setDecisions((all) => ({ ...all, [row]: d }))} showMissing={showMissing} />
          <Nav onBack={() => setStep(2)} onNext={confirm} nextLabel="Confirmar y registrar" pending={pending} />
        </>
      )}

      {step === 4 && result && <BatchDone result={result} onAnother={() => { setStep(1); setPreview(null); setDecisions({}); setResult(null); setShowMissing(false); }} />}
    </div>
  );
}

function Nav({ onBack, onNext, nextLabel, disabled, pending }: { onBack: () => void; onNext: () => void; nextLabel: string; disabled?: boolean; pending?: boolean }) {
  return (
    <div className="flex flex-col-reverse justify-between gap-3 sm:flex-row">
      <Button variant="quiet" onClick={onBack} icon={<ArrowLeft aria-hidden className="size-5" />}>Atrás</Button>
      <Button onClick={onNext} disabled={disabled} pending={pending} pendingLabel="Registrando…" icon={<ArrowRight aria-hidden className="size-5" />}>{nextLabel}</Button>
    </div>
  );
}
