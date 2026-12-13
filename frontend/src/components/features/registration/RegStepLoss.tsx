import { Choice } from "@/components/ui/Choice";
import { LOSS_OPTIONS, LOSS_RANGE_OPTIONS } from "@/lib/catalogs";
import type { Loss } from "@/types";
import { FromChat } from "../request/FromChat";
import { FieldError, type StepProps } from "./shared";

/** Paso 4 · Qué te pasó: qué perdiste y una pérdida estimada en rangos. */
export function RegStepLoss({ draft, onChange, errors }: StepProps) {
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
    </div>
  );
}
