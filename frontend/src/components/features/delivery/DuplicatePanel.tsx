import { useState } from "react";
import { Ban, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { describedBy, Field, Textarea } from "@/components/ui/Field";
import type { DuplicateAlert } from "@/types/delivery";

interface Props {
  alert: DuplicateAlert;
  busy: "cancel" | "register" | null;
  onCancel: () => void;
  onRegister: (justification: string) => void;
  onChangeSupport: () => void;
}

/** Alerta de duplicado antes de guardar. Nunca dice qué entidad hizo la entrega anterior ni por cuánto. */
export function DuplicatePanel({ alert, busy, onCancel, onRegister, onChangeSupport }: Props) {
  const [justifying, setJustifying] = useState(false);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | undefined>();

  const register = () => {
    if (!text.trim()) return setError("Escribe por qué registras de todas formas.");
    onRegister(text);
  };

  return (
    <section role="alert" aria-labelledby="alerta-duplicado" className="rounded-xl border-2 border-warning bg-surface p-4 sm:p-5">
      <h2 id="alerta-duplicado" className="flex items-center gap-2 font-serif text-xl font-semibold text-warning">
        <TriangleAlert aria-hidden className="size-6 shrink-0" /> Posible duplicado
      </h2>
      <p className="mt-2">
        {alert.message} <span className="tabular">{alert.documentMasked}</span> ya tiene registrada una entrega de <strong>{alert.supportLabel}</strong>.
      </p>
      <p className="mt-1 text-sm text-muted">Por privacidad no mostramos qué entidad hizo la entrega anterior ni su valor. No se ha guardado nada todavía.</p>

      {!justifying ? (
        <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          <Button onClick={onCancel} pending={busy === "cancel"} pendingLabel="Cancelando…" icon={<Ban aria-hidden className="size-5" />}>Cancelar la entrega</Button>
          <Button variant="secondary" onClick={() => setJustifying(true)} disabled={busy !== null}>Registrar de todas formas</Button>
          <Button variant="quiet" onClick={onChangeSupport} disabled={busy !== null}>Cambiar el programa o el apoyo</Button>
        </div>
      ) : (
        <div className="mt-4 flex flex-col gap-3">
          <Field id="justification" label="Justificación" hint="Queda visible para el ente de control." error={error}>
            <Textarea id="justification" maxLength={1000} placeholder="Segundo desembolso aprobado por comité del 30/10/2026" value={text} onChange={(e) => { setText(e.target.value); setError(undefined); }} aria-invalid={Boolean(error)} aria-describedby={describedBy("justification", true, error)} />
          </Field>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button onClick={register} pending={busy === "register"} pendingLabel="Registrando…">Registrar con justificación</Button>
            <Button variant="quiet" onClick={() => setJustifying(false)} disabled={busy !== null}>Volver</Button>
          </div>
        </div>
      )}
    </section>
  );
}
