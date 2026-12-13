import { Choice } from "@/components/ui/Choice";
import { describedBy, Field, Input, Textarea } from "@/components/ui/Field";
import { DESIRED_BENEFIT_MAX } from "@/lib/drafts";
import { useOpenSupportOptions } from "@/hooks/useOpenSupportOptions";
import { lossLabel, REQUEST_LOSSES } from "@/lib/catalogs";
import type { City } from "@/types";
import type { RequestDraft } from "@/lib/drafts";
import type { Loss } from "@/types";
import { FromChat } from "./FromChat";

export type WhatHappenedErrors = Partial<Record<"losses" | "supportType" | "story", string>>;

interface StepProps {
  draft: RequestDraft;
  /** Ciudad y comuna del negocio: solo se ofrecen apoyos con programa abierto allí. */
  city?: City;
  comuna?: string;
  onChange: (patch: Partial<RequestDraft>) => void;
  errors: WhatHappenedErrors;
  prefilled: boolean;
}

/** Paso 2 · Qué te pasó: qué perdiste, qué apoyo necesitas y tu relato (sin fotos: son Could). */
export function StepWhatHappened({ draft, onChange, errors, prefilled, city, comuna }: StepProps) {
  const supports = useOpenSupportOptions(city, comuna);
  const toggle = (loss: Loss) =>
    onChange({ losses: draft.losses.includes(loss) ? draft.losses.filter((l) => l !== loss) : [...draft.losses, loss] });
  const chat = (field: string) => draft.fromChat.includes(field);

  return (
    <div className="flex flex-col gap-6">
      <fieldset aria-describedby={errors.losses ? "perdidas-error" : prefilled ? "perdidas-hint" : undefined}>
        <legend className="mb-2 text-lg font-semibold">
          ¿Qué perdiste?<FromChat show={chat("losses")} />
        </legend>
        <div className="grid grid-cols-2 gap-2">
          {REQUEST_LOSSES.map((loss) => (
            <Choice key={loss} type="checkbox" checked={draft.losses.includes(loss)} onChange={() => toggle(loss)} title={lossLabel(loss)} />
          ))}
        </div>
        {prefilled && !errors.losses && <p id="perdidas-hint" className="mt-2 text-sm text-muted">Lo trajimos de tu registro. Puedes cambiarlo.</p>}
        {errors.losses && <p id="perdidas-error" role="alert" className="mt-2 text-sm font-semibold text-danger">{errors.losses}</p>}
      </fieldset>

      <fieldset aria-describedby={errors.supportType ? "apoyo-error" : undefined}>
        <legend className="mb-2 text-lg font-semibold">
          ¿Qué apoyo necesitas?<FromChat show={chat("supportType")} />
        </legend>
        <div className="flex flex-col gap-2">
          {supports.loading && <p className="text-muted">Buscando los apoyos abiertos en tu ciudad…</p>}
          {!supports.loading && supports.options.length === 0 && (
            <p className="text-muted">Por ahora no hay programas de apoyo abiertos en {city}. Tu negocio queda registrado y te avisamos cuando se abra uno.</p>
          )}
          {supports.options.map((o) => (
            <Choice
              key={o.value}
              type="radio"
              name="apoyo"
              checked={draft.supportType === o.value}
              onChange={() => onChange({ supportType: o.value })}
              title={o.label}
              description={o.description}
            />
          ))}
        </div>
        {errors.supportType && <p id="apoyo-error" role="alert" className="mt-2 text-sm font-semibold text-danger">{errors.supportType}</p>}
      </fieldset>

      <Field
        id="beneficio-deseado"
        label="Beneficio deseado (opcional)"
        hint="Si ya sabes qué te ayudaría, escríbelo. Ejemplo: una nevera para el puesto."
      >
        <Input
          id="beneficio-deseado"
          maxLength={DESIRED_BENEFIT_MAX}
          value={draft.desiredBenefit ?? ""}
          onChange={(e) => onChange({ desiredBenefit: e.target.value })}
          aria-describedby={describedBy("beneficio-deseado", true)}
        />
      </Field>

      <Field
        id="relato"
        label={<>Cuéntanos con tus palabras qué necesitas<FromChat show={chat("story")} /></>}
        hint="Guardamos tus palabras tal cual. Nadie las reescribe."
        error={errors.story}
      >
        <Textarea
          id="relato"
          placeholder="Escribe aquí"
          maxLength={1000}
          value={draft.story}
          onChange={(e) => onChange({ story: e.target.value })}
          aria-invalid={errors.story ? true : undefined}
          aria-describedby={describedBy("relato", true, errors.story)}
        />
      </Field>
    </div>
  );
}
