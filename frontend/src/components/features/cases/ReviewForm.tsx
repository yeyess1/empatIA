"use client";

import { useState } from "react";
import { CircleCheck, Save } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Choice } from "@/components/ui/Choice";
import { describedBy, Field, Textarea } from "@/components/ui/Field";
import { ApiError } from "@/lib/api/client";
import type { RequestFile, ReviewDecision } from "@/types/entity";

const DECISIONS: { value: ReviewDecision; label: string; description: string }[] = [
  { value: "approve", label: "Aprobar", description: "Cumple. Luego la marcas como entregada." },
  { value: "request_info", label: "Pedir más información", description: "La persona la verá en Mi espacio." },
  { value: "reject", label: "Rechazar", description: "Escribe el motivo: la persona lo verá." },
];

/** Formulario de decisión de la solicitud, con la lista de verificación del programa. */
export function ReviewForm({ file, onDecided }: { file: RequestFile; onDecided: () => void }) {
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [decision, setDecision] = useState<ReviewDecision | null>(null);
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<{ decision?: string; reason?: string }>({});
  const [status, setStatus] = useState<"idle" | "sending" | "error">("idle");
  const [message, setMessage] = useState<string | null>(null);

  if (file.decided) {
    return (
      <aside className="rounded-xl border border-border bg-surface p-4" aria-labelledby="decision-titulo">
        <h2 id="decision-titulo" className="flex items-center gap-2 font-semibold text-success">
          <CircleCheck aria-hidden className="size-5" /> Decisión: {file.decided}
        </h2>
        <p className="mt-1">{message ?? "Esta solicitud ya tiene una decisión."}</p>
      </aside>
    );
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const found: typeof errors = {};
    if (!decision) found.decision = "Elige una decisión.";
    if (decision && decision !== "approve" && reason.trim().length < 3) found.reason = "Escribe el motivo para la persona.";
    setErrors(found);
    if (Object.keys(found).length || !decision) return;
    setStatus("sending");
    try {
      const { repo } = await import("@/lib/data");
      setMessage(await repo.reviewRequest(file.folio, decision, checked, reason.trim() || undefined));
      onDecided();
    } catch (error) {
      setMessage(error instanceof ApiError && error.status < 500 ? error.message : null);
      setStatus("error");
    }
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5 rounded-xl border border-border bg-surface p-4 lg:sticky lg:top-6" aria-labelledby="decision-titulo">
      <h2 id="decision-titulo" className="font-serif text-xl font-semibold">Revisar y decidir</h2>
      <fieldset>
        <legend className="mb-2 font-semibold">Lista de verificación</legend>
        <div className="flex flex-col gap-2">
          {file.checklist.map((item) => (
            <Choice key={item.code} type="checkbox" checked={Boolean(checked[item.code])} onChange={() => setChecked((c) => ({ ...c, [item.code]: !c[item.code] }))} title={item.label} />
          ))}
        </div>
      </fieldset>
      <fieldset aria-describedby={errors.decision ? "decision-error" : undefined}>
        <legend className="mb-2 font-semibold">Decisión</legend>
        <div className="flex flex-col gap-2">
          {DECISIONS.map((d) => (
            <Choice key={d.value} type="radio" name="decision" checked={decision === d.value} onChange={() => { setDecision(d.value); setErrors({}); }} title={d.label} description={d.description} />
          ))}
        </div>
        {errors.decision && <p id="decision-error" role="alert" className="mt-2 text-sm font-semibold text-danger">{errors.decision}</p>}
      </fieldset>
      {decision && decision !== "approve" && (
        <Field id="motivo" label="Motivo para la persona" hint="Escríbelo en palabras sencillas." error={errors.reason}>
          <Textarea id="motivo" maxLength={1000} value={reason} onChange={(e) => { setReason(e.target.value); setErrors({}); }} aria-invalid={errors.reason ? true : undefined} aria-describedby={describedBy("motivo", true, errors.reason)} />
        </Field>
      )}
      {status === "error" && <p role="alert" className="font-semibold text-danger">{message ?? "No pudimos guardar la decisión. Intenta de nuevo."}</p>}
      <Button type="submit" block pending={status === "sending"} pendingLabel="Guardando…" icon={<Save aria-hidden className="size-5" />}>
        Guardar decisión
      </Button>
    </form>
  );
}
