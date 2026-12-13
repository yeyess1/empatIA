import { Choice } from "@/components/ui/Choice";
import { describedBy, Field, Textarea } from "@/components/ui/Field";
import { REPORT_KIND_OPTIONS } from "@/lib/catalogs";
import type { ReportDraft } from "@/lib/drafts";
import type { ReportErrors } from "./validation";

interface Props {
  draft: ReportDraft;
  onChange: (patch: Partial<ReportDraft>) => void;
  errors: ReportErrors;
}

/** Paso 1 · Qué irregularidad ocurrió y relato reservado para revisión / ente de control. */
export function ReportStepWhat({ draft, onChange, errors }: Props) {
  return (
    <div className="flex flex-col gap-6">
      <fieldset>
        <legend className="mb-2 text-lg font-semibold">¿Qué irregularidad quieres reportar?</legend>
        <div className="flex flex-col gap-2">
          {REPORT_KIND_OPTIONS.map((option) => (
            <Choice
              key={option.value}
              type="radio"
              name="report-kind"
              checked={draft.kind === option.value}
              onChange={() => onChange({ kind: option.value })}
              title={option.label}
              description={option.description}
            />
          ))}
        </div>
        {errors.kind && (
          <p id="report-kind-error" role="alert" className="mt-2 text-sm font-semibold text-danger">
            {errors.kind}
          </p>
        )}
      </fieldset>

      <Field
        id="report-story"
        label="Cuéntanos qué pasó"
        hint="Este relato es reservado: nunca se muestra a la entidad señalada."
        error={errors.story}
      >
        <Textarea
          id="report-story"
          rows={4}
          maxLength={4000}
          placeholder="Ejemplo: En el punto de entrega un señor me pidió 50 mil pesos para incluirme en la lista…"
          value={draft.story}
          onChange={(e) => onChange({ story: e.target.value })}
          aria-invalid={errors.story ? true : undefined}
          aria-describedby={describedBy("report-story", true, errors.story)}
        />
      </Field>
    </div>
  );
}
