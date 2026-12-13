"use client";

import { useState } from "react";
import { CircleCheck, Send } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Choice } from "@/components/ui/Choice";
import { describedBy, Field, Textarea } from "@/components/ui/Field";
import { Receipt } from "@/components/ui/Receipt";
import { Status } from "@/components/ui/Status";
import { ApiError } from "@/lib/api/client";
import { formatDate, formatDateTime, formatMoney } from "@/lib/format";
import type { DisputeAnswer, DisputeFile } from "@/types/entity";
import { CaseLoader, CaseRow } from "./CaseLoader";

const ANSWERS: { value: DisputeAnswer; label: string; description: string }[] = [
  { value: "answered", label: "Sí se entregó", description: "Adjunta el comprobante o explica cómo se entregó." },
  { value: "corrected", label: "Corregimos la entrega", description: "Hubo un error y ya lo arreglaron." },
  { value: "acknowledged", label: "No se entregó", description: "Reconoces el problema y dices qué sigue." },
];

/** Ficha de una disputa «No lo recibí» con el formulario de respuesta (plazo de 5 días hábiles). */
export function DisputeCaseView({ id }: { id: string }) {
  return (
    <CaseLoader section="Disputas" back={{ href: "/entidades/alertas", label: "Volver a Alertas" }} load={(repo) => repo.getDispute(id)}>
      {(dispute) => (
        <div className="mt-1 grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
          <Receipt folio={dispute.deliveryFolio} labelledBy="disputa-titulo">
            <h1 id="disputa-titulo" className="font-serif text-2xl font-semibold">Disputa «No lo recibí»</h1>
            <Status value="en_disputa" className="mt-1" />
            <dl className="mt-3 divide-y divide-divider">
              <CaseRow label="Documento"><span className="tabular">{dispute.doc}</span></CaseRow>
              <CaseRow label="Apoyo">{dispute.supportLabel} · {dispute.programName}</CaseRow>
              {dispute.amount !== undefined && <CaseRow label="Valor"><span className="tabular">{formatMoney(dispute.amount)}</span></CaseRow>}
              <CaseRow label="Entregado el"><span className="tabular">{formatDate(dispute.deliveredAt)}</span></CaseRow>
              <CaseRow label="Dónde">{dispute.place}</CaseRow>
              {dispute.receiptCode && <CaseRow label="Comprobante"><span className="tabular">{dispute.receiptCode}</span></CaseRow>}
              <CaseRow label="Lo que dijo">{dispute.citizenComment ? `«${dispute.citizenComment}»` : "Sin comentario."}</CaseRow>
              <CaseRow label="Estado">{dispute.statusLabel}</CaseRow>
              <CaseRow label="Responde antes de"><span className="tabular">{formatDateTime(dispute.dueAt)}</span></CaseRow>
            </dl>
          </Receipt>
          <AnswerForm dispute={dispute} />
        </div>
      )}
    </CaseLoader>
  );
}

function AnswerForm({ dispute }: { dispute: DisputeFile }) {
  const [answer, setAnswer] = useState<DisputeAnswer | null>(null);
  const [text, setText] = useState("");
  const [errors, setErrors] = useState<{ answer?: string; text?: string }>({});
  const [status, setStatus] = useState<"idle" | "sending" | "done" | "error">("idle");
  const [message, setMessage] = useState<string | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const found: typeof errors = {};
    if (!answer) found.answer = "Elige qué pasó con la entrega.";
    if (text.trim().length < 3) found.text = "Escribe tu respuesta para la persona.";
    setErrors(found);
    if (Object.keys(found).length || !answer) return;
    setStatus("sending");
    try {
      const { repo } = await import("@/lib/data");
      setMessage(await repo.answerDispute(dispute.id, answer, text.trim()));
      setStatus("done");
    } catch (error) {
      setMessage(error instanceof ApiError && error.status < 500 ? error.message : null);
      setStatus("error");
    }
  }

  if (status === "done") {
    return (
      <aside className="rounded-xl border border-border bg-surface p-4" role="status">
        <p className="flex items-center gap-2 font-semibold text-success"><CircleCheck aria-hidden className="size-5" /> Respuesta enviada</p>
        <p className="mt-1">{message}</p>
      </aside>
    );
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5 rounded-xl border border-border bg-surface p-4 lg:sticky lg:top-6" aria-labelledby="respuesta-titulo">
      <h2 id="respuesta-titulo" className="font-serif text-xl font-semibold">Responder la disputa</h2>
      <fieldset aria-describedby={errors.answer ? "respuesta-tipo-error" : undefined}>
        <legend className="mb-2 font-semibold">¿Qué pasó con la entrega?</legend>
        <div className="flex flex-col gap-2">
          {ANSWERS.map((a) => (
            <Choice key={a.value} type="radio" name="respuesta" checked={answer === a.value} onChange={() => { setAnswer(a.value); setErrors({}); }} title={a.label} description={a.description} />
          ))}
        </div>
        {errors.answer && <p id="respuesta-tipo-error" role="alert" className="mt-2 text-sm font-semibold text-danger">{errors.answer}</p>}
      </fieldset>
      <Field id="respuesta-texto" label="Respuesta para la persona" hint="La verá en Mi espacio." error={errors.text}>
        <Textarea id="respuesta-texto" maxLength={2000} value={text} onChange={(e) => { setText(e.target.value); setErrors({}); }} aria-invalid={errors.text ? true : undefined} aria-describedby={describedBy("respuesta-texto", true, errors.text)} />
      </Field>
      {status === "error" && <p role="alert" className="font-semibold text-danger">{message ?? "No pudimos enviar la respuesta. Intenta de nuevo."}</p>}
      <Button type="submit" block pending={status === "sending"} pendingLabel="Enviando…" icon={<Send aria-hidden className="size-5" />}>
        Enviar respuesta
      </Button>
    </form>
  );
}
