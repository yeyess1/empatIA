import { MapPinOff } from "lucide-react";
import { Choice } from "@/components/ui/Choice";
import { describedBy, Field, Input, Select } from "@/components/ui/Field";
import { ZONES } from "@/lib/delivery-catalog";
import { ChoiceGroup, StepHeading, type StepProps } from "./shared";

/** Paso 4 · Ubicación sin dirección exacta: departamento, municipio, zona, comuna y barrio o vereda. */
export function StepPlace({ draft, ctx, errors, onChange }: StepProps) {
  const program = ctx.programs.find((p) => p.id === draft.programId);
  const allowed = program ? new Set(program.municipalities.map((m) => m.code)) : null;
  const munis = ctx.municipalities.filter((m) => !allowed || allowed.has(m.code));
  const muni = ctx.municipalities.find((m) => m.code === draft.municipalityCode);
  const comunas = (muni?.comunas ?? []).filter((c) => !program?.comunaIds || program.comunaIds.includes(c.id));

  return (
    <>
      <StepHeading title="¿Dónde se entregó?">Sin dirección exacta: basta con la comuna y el barrio o la vereda.</StepHeading>
      <div className="grid gap-4 md:grid-cols-2">
        <Field id="department" label="Departamento">
          <Input id="department" value={muni?.department ?? ""} placeholder="Se llena con el municipio" readOnly className="bg-background" />
        </Field>
        <Field id="municipalityCode" label="Municipio" hint={program && munis.length === 1 ? "El programa solo cubre este municipio." : undefined} error={errors.municipalityCode}>
          <Select id="municipalityCode" value={draft.municipalityCode} onChange={(e) => onChange({ municipalityCode: e.target.value, comunaId: "" })} aria-invalid={Boolean(errors.municipalityCode)} aria-describedby={describedBy("municipalityCode", program && munis.length === 1, errors.municipalityCode)}>
            <option value="">Elige el municipio</option>
            {munis.map((m) => <option key={m.code} value={m.code}>{m.name}</option>)}
          </Select>
        </Field>
        <div className="md:col-span-2">
          <ChoiceGroup id="zone" legend="Zona" error={errors.zone}>
            <div className="grid grid-cols-2 gap-2">
              {ZONES.map((z) => (
                <Choice key={z.value} type="radio" name="zona" checked={draft.zone === z.value} onChange={() => onChange({ zone: z.value })} title={z.label} />
              ))}
            </div>
          </ChoiceGroup>
        </div>
        <Field id="comunaId" label={draft.zone === "rural" ? "Corregimiento o comuna" : "Comuna o localidad"} error={errors.comunaId}>
          <Select id="comunaId" value={draft.comunaId} disabled={!muni} onChange={(e) => onChange({ comunaId: e.target.value })} aria-invalid={Boolean(errors.comunaId)} aria-describedby={describedBy("comunaId", null, errors.comunaId)}>
            <option value="">{muni ? "Elige la comuna" : "Primero elige el municipio"}</option>
            {comunas.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        </Field>
        <Field id="neighborhood" label={draft.zone === "rural" ? "Vereda (opcional)" : "Barrio (opcional)"}>
          <Input id="neighborhood" placeholder={draft.zone === "rural" ? "La Florida" : "Lago Uribe"} value={draft.neighborhood} onChange={(e) => onChange({ neighborhood: e.target.value })} />
        </Field>
      </div>
      <p className="mt-5 flex items-start gap-2 text-sm text-muted">
        <MapPinOff aria-hidden className="mt-0.5 size-5 shrink-0" />
        <span>No escribas la dirección de la persona. El tablero público solo muestra cifras por comuna.</span>
      </p>
    </>
  );
}
