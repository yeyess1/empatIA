import { Choice } from "@/components/ui/Choice";
import { DateSelect } from "@/components/ui/DateSelect";
import { describedBy, Field, Input, Select } from "@/components/ui/Field";
import { CITIES, COMUNAS } from "@/lib/catalogs";
import type { ReportDraft } from "@/lib/drafts";
import type { ReportTargets } from "@/types";
import type { ReportErrors } from "./validation";

interface Props {
  draft: ReportDraft;
  targets: ReportTargets;
  onChange: (patch: Partial<ReportDraft>) => void;
  errors: ReportErrors;
}

/** Paso 2 · Ciudad (obligatoria), comuna, barrio, fecha aproximada y entidad/programa (opcionales). */
export function ReportStepWhere({ draft, targets, onChange, errors }: Props) {
  const visiblePrograms = draft.entityId
    ? targets.programs.filter((p) => p.entityId === draft.entityId)
    : targets.programs;

  return (
    <div className="flex flex-col gap-6">
      <fieldset>
        <legend className="mb-2 text-lg font-semibold">¿En qué ciudad pasó?</legend>
        <div className="flex flex-col gap-2">
          {CITIES.map((city) => (
            <Choice
              key={city}
              type="radio"
              name="report-city"
              checked={draft.city === city}
              onChange={() => onChange({ city, comuna: "", entityId: "", programId: "" })}
              title={city}
            />
          ))}
        </div>
        {errors.city && (
          <p id="report-city-error" role="alert" className="mt-2 text-sm font-semibold text-danger">
            {errors.city}
          </p>
        )}
      </fieldset>

      {draft.city && (
        <Field
          id="report-comuna"
          label="Comuna (opcional)"
          hint="Si no conoces la comuna exacta, puedes dejarlo sin elegir."
        >
          <Select
            id="report-comuna"
            value={draft.comuna}
            onChange={(e) => onChange({ comuna: e.target.value })}
            aria-describedby={describedBy("report-comuna", true)}
          >
            <option value="">No sé / Prefiero no indicarlo</option>
            {COMUNAS[draft.city].map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </Select>
        </Field>
      )}

      <Field
        id="report-neighborhood"
        label="Barrio o sector (opcional)"
        hint="Por ejemplo: Centro, Lago Uribe, Cuba."
      >
        <Input
          id="report-neighborhood"
          maxLength={120}
          placeholder="Nombre del barrio o punto de entrega"
          value={draft.neighborhood}
          onChange={(e) => onChange({ neighborhood: e.target.value })}
          aria-describedby={describedBy("report-neighborhood", true)}
        />
      </Field>

      <fieldset className="flex flex-col gap-1.5">
        <legend className="mb-1.5 font-semibold">Fecha aproximada (opcional)</legend>
        <DateSelect
          id="report-date"
          value={draft.approxDate}
          onChange={(approxDate) => onChange({ approxDate })}
          invalid={Boolean(errors.approxDate)}
          describedBy={describedBy("report-date", true, errors.approxDate)}
        />
        <p id="report-date-hint" className="text-sm text-muted">
          Si no recuerdas el día exacto, pon una fecha aproximada o déjala vacía.
        </p>
        {errors.approxDate && (
          <p id="report-date-error" role="alert" className="text-sm font-semibold text-danger">
            {errors.approxDate}
          </p>
        )}
      </fieldset>

      {targets.entities.length > 0 && (
        <Field
          id="report-entity"
          label="Entidad señalada (opcional)"
          hint="Solo si sabes qué entidad o fundación estaba a cargo."
        >
          <Select
            id="report-entity"
            value={draft.entityId}
            onChange={(e) => {
              const entityId = e.target.value;
              const matchesProgram = targets.programs.some(
                (p) => p.id === draft.programId && (!entityId || p.entityId === entityId),
              );
              onChange({ entityId, programId: matchesProgram ? draft.programId : "" });
            }}
            aria-describedby={describedBy("report-entity", true)}
          >
            <option value="">No sé / Prefiero no indicarlo</option>
            {targets.entities.map((entity) => (
              <option key={entity.id} value={entity.id}>
                {entity.name}
              </option>
            ))}
          </Select>
        </Field>
      )}

      {visiblePrograms.length > 0 && (
        <Field id="report-program" label="Programa de apoyo (opcional)">
          <Select
            id="report-program"
            value={draft.programId}
            onChange={(e) => {
              const programId = e.target.value;
              const found = targets.programs.find((p) => p.id === programId);
              onChange({ programId, entityId: found ? found.entityId : draft.entityId });
            }}
          >
            <option value="">No sé / Ninguno en particular</option>
            {visiblePrograms.map((program) => (
              <option key={program.id} value={program.id}>
                {program.name}
              </option>
            ))}
          </Select>
        </Field>
      )}
    </div>
  );
}
