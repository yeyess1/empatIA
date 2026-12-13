import { ShieldCheck } from "lucide-react";
import { Choice } from "@/components/ui/Choice";
import { describedBy, Field, Input, Select } from "@/components/ui/Field";
import { BENEFICIARY_KINDS, DOC_TYPES } from "@/lib/delivery-catalog";
import type { DeliveryDocType } from "@/types/delivery";
import { ChoiceGroup, StepHeading, type StepProps } from "./shared";

/** Paso 2 · Beneficiario: solo tipo y número de documento. Sin nombre, teléfono ni dirección. */
export function StepBeneficiary({ draft, errors, onChange }: StepProps) {
  const isCC = draft.docType === "CC";
  return (
    <>
      <StepHeading title="¿Quién recibe el apoyo?">Con el documento basta para revisar duplicados.</StepHeading>
      <div className="flex flex-col gap-5">
        <ChoiceGroup id="beneficiaryKind" legend="Tipo de beneficiario">
          <div className="grid gap-2 md:grid-cols-3">
            {BENEFICIARY_KINDS.map((k) => (
              <Choice key={k.value} type="radio" name="beneficiario" checked={draft.beneficiaryKind === k.value} onChange={() => onChange({ beneficiaryKind: k.value })} title={k.label} description={k.description} />
            ))}
          </div>
        </ChoiceGroup>

        <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <Field id="docType" label="Tipo de documento">
            <Select id="docType" value={draft.docType} onChange={(e) => onChange({ docType: e.target.value as DeliveryDocType })}>
              {DOC_TYPES.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
            </Select>
          </Field>
          <Field id="docNumber" label="Número de documento" hint={isCC ? "Sin puntos ni espacios. Ej.: 1088000101" : undefined} error={errors.docNumber}>
            <Input
              id="docNumber"
              className="tabular"
              inputMode={isCC ? "numeric" : "text"}
              autoComplete="off"
              value={draft.docNumber}
              onChange={(e) => onChange({ docNumber: e.target.value })}
              aria-invalid={Boolean(errors.docNumber)}
              aria-describedby={describedBy("docNumber", isCC, errors.docNumber)}
            />
          </Field>
        </div>

        <ChoiceGroup id="minor" legend="Edad" error={errors.minor}>
          <Choice type="checkbox" checked={draft.minor} onChange={(e) => onChange({ minor: e.target.checked })} title="El documento es de un menor de edad" description="Si es así, registra al adulto responsable del hogar." />
        </ChoiceGroup>

        <p className="flex items-start gap-2 rounded-lg border border-border bg-background p-3 text-sm text-muted">
          <ShieldCheck aria-hidden className="mt-0.5 size-5 shrink-0 text-success" />
          <span>EmpatIA guarda el documento como una huella cifrada (HMAC). No pedimos nombre, teléfono ni dirección, y en las listas solo verás <span className="tabular">CC ****0101</span>.</span>
        </p>
      </div>
    </>
  );
}
