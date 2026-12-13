import { Choice } from "@/components/ui/Choice";
import { describedBy, Field, Input, Textarea } from "@/components/ui/Field";
import { DESIRED_BENEFIT_MAX } from "@/lib/drafts";
import { useOpenSupportOptions } from "@/hooks/useOpenSupportOptions";
import { LOSS_OPTIONS, LOSS_RANGE_OPTIONS } from "@/lib/catalogs";
import type { Loss } from "@/types";
import { FromChat } from "../request/FromChat";
import { FieldError, type StepProps } from "./shared";

export const NOTES_MAX = 1000;

/** Paso 4 · Qué te pasó y qué necesitas: pérdidas, rango estimado, apoyo pedido y observaciones. */
export function RegStepLoss({ draft, onChange, errors }: StepProps) {
  const supports = useOpenSupportOptions(draft.city, draft.comuna);
  const toggle = (loss: Loss) =>
    onChange({ losses: draft.losses.includes(loss) ? draft.losses.filter((l) => l !== loss) : [...draft.losses, loss] });
  return (
    <div className="flex flex-col gap-6">
      <fieldset>
        <legend className="mb-2 text-lg font-semibold">¿Qué perdiste con el sismo?<FromChat show={draft.fromChat.includes("losses")} /></legend>
        <p className="mb-2 text-sm text-muted">Puedes marcar varias.</p>
        <div className="flex flex-col gap-2">
          {LOSS_OPTIONS.map((o) => (
            <Choice key={o.value} type="checkbox" checked={draft.losses.includes(o.value)} onChange={() => toggle(o.value)} title={o.label} />
          ))}
        </div>
        <FieldError id="losses" error={errors.losses} />
      </fieldset>
      <fieldset>
        <legend className="mb-2 text-lg font-semibold">¿Cuánto calculas que perdiste?<FromChat show={draft.fromChat.includes("estimatedLoss")} /></legend>
        <div className="flex flex-col gap-2">
          {LOSS_RANGE_OPTIONS.map((o) => (
            <Choice key={o.value} type="radio" name="rango" checked={draft.estimatedLoss === o.value} onChange={() => onChange({ estimatedLoss: o.value })} title={<span className="tabular">{o.label}</span>} />
          ))}
        </div>
        <FieldError id="estimatedLoss" error={errors.estimatedLoss} />
      </fieldset>
      <fieldset>
        <legend className="mb-2 text-lg font-semibold">¿Qué apoyo necesitas?</legend>
        <div className="flex flex-col gap-2">
          {supports.loading && <p className="text-muted">Buscando los apoyos abiertos en tu ciudad…</p>}
          {!supports.loading && supports.options.length === 0 && (
            <p className="text-muted">Por ahora no hay programas de apoyo abiertos en {draft.city}. Igual quedas registrado.</p>
          )}
          {supports.options.map((o) => (
            <Choice key={o.value} type="radio" name="reg-apoyo" checked={draft.supportType === o.value} onChange={() => onChange({ supportType: o.value })} title={o.label} description={o.description} />
          ))}
        </div>
        <FieldError id="supportType" error={errors.supportType} />
      </fieldset>

      <Field
        id="reg-beneficio-deseado"
        label="Beneficio deseado (opcional)"
        hint="Si ya sabes qué te ayudaría, escríbelo. Ejemplo: una nevera para el puesto."
      >
        <Input
          id="reg-beneficio-deseado"
          maxLength={DESIRED_BENEFIT_MAX}
          value={draft.desiredBenefit ?? ""}
          onChange={(e) => onChange({ desiredBenefit: e.target.value })}
          aria-describedby={describedBy("reg-beneficio-deseado", true)}
        />
      </Field>
      <Field id="observaciones" label="Comentarios u observaciones" hint="Cuéntanos con tus palabras qué pasó y qué necesitas. Lo guardamos tal cual." error={errors.notes}>
        <Textarea
          id="observaciones"
          placeholder="Escribe aquí"
          maxLength={NOTES_MAX}
          value={draft.notes}
          onChange={(e) => onChange({ notes: e.target.value })}
          aria-invalid={errors.notes ? true : undefined}
          aria-describedby={describedBy("observaciones", true, errors.notes)}
        />
      </Field>
      <p className="-mt-4 text-right text-sm text-muted"><span className="tabular">{draft.notes.length}</span> de <span className="tabular">{NOTES_MAX}</span></p>
    </div>
  );
}
