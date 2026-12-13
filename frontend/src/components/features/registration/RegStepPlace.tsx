import { Choice } from "@/components/ui/Choice";
import { describedBy, Field, Select } from "@/components/ui/Field";
import { CITIES, COMUNAS } from "@/lib/catalogs";
import { FromChat } from "../request/FromChat";
import { FieldError, type StepProps } from "./shared";

/** Paso 3 · Dónde trabajas: ciudad y comuna (obligatoria: es la unidad del tablero). */
export function RegStepPlace({ draft, onChange, errors }: StepProps) {
  return (
    <div className="flex flex-col gap-6">
      <fieldset>
        <legend className="mb-2 text-lg font-semibold">¿En qué ciudad trabajas?<FromChat show={draft.fromChat.includes("city")} /></legend>
        <div className="flex flex-col gap-2">
          {CITIES.map((city) => (
            <Choice key={city} type="radio" name="ciudad" checked={draft.city === city} onChange={() => onChange({ city, comuna: "" })} title={city} />
          ))}
        </div>
        <FieldError id="city" error={errors.city} />
      </fieldset>

      {draft.city && (
        <Field
          id="comuna"
          label={<>Comuna<FromChat show={draft.fromChat.includes("comuna")} /></>}
          hint="Si no sabes tu comuna, elige la del barrio donde vendes."
          error={errors.comuna}
        >
          <Select
            id="comuna"
            value={draft.comuna}
            onChange={(e) => onChange({ comuna: e.target.value })}
            aria-invalid={errors.comuna ? true : undefined}
            aria-describedby={describedBy("comuna", true, errors.comuna)}
          >
            <option value="">Elige tu comuna</option>
            {COMUNAS[draft.city].map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </Select>
        </Field>
      )}
    </div>
  );
}
