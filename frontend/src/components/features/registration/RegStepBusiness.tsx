import { Choice } from "@/components/ui/Choice";
import { describedBy, Field, Input } from "@/components/ui/Field";
import { MODALITY_OPTIONS, TRADE_OPTIONS } from "@/lib/catalogs";
import type { RegistrationDraft } from "@/lib/drafts";
import { FromChat } from "../request/FromChat";
import { FieldError, type StepProps } from "./shared";

/** Paso 2 · Tu negocio. Informal: oficio y modalidad. Formal: NIT o RUT, matrícula y dirección. */
export function RegStepBusiness({ draft, onChange, errors }: StepProps) {
  const chat = (field: string) => <FromChat show={draft.fromChat.includes(field)} />;
  const text = (id: string, field: keyof RegistrationDraft, label: string, hint?: string, error?: string) => (
    <Field id={id} label={<>{label}{chat(field)}</>} hint={hint} error={error}>
      <Input
        id={id}
        value={String(draft[field] ?? "")}
        onChange={(e) => onChange({ [field]: e.target.value })}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, hint, error)}
      />
    </Field>
  );

  return (
    <div className="flex flex-col gap-6">
      <fieldset>
        <legend className="mb-2 text-lg font-semibold">¿Tu negocio es formal o informal?{chat("formal")}</legend>
        <div className="flex flex-col gap-2">
          <Choice type="radio" name="formal" checked={draft.formal === false} onChange={() => onChange({ formal: false })} title="Informal" description="Vendo en la calle, en un puesto o sin RUT" />
          <Choice type="radio" name="formal" checked={draft.formal === true} onChange={() => onChange({ formal: true })} title="Formal" description="Tengo NIT o RUT y matrícula mercantil" />
        </div>
        <FieldError id="formal" error={errors.formal} />
      </fieldset>

      {draft.formal !== null && text("negocio-nombre", "businessName", "Nombre de tu negocio", "Ejemplo: Jugos en carrito", errors.businessName)}

      {draft.formal === false && (
        <>
          <fieldset>
            <legend className="mb-2 text-lg font-semibold">¿Qué vendes?{chat("trade")}</legend>
            <div className="grid grid-cols-2 gap-2">
              {TRADE_OPTIONS.map((o) => (
                <Choice key={o.value} type="radio" name="oficio" checked={draft.trade === o.value} onChange={() => onChange({ trade: o.value })} title={o.label} />
              ))}
            </div>
            <FieldError id="trade" error={errors.trade} />
          </fieldset>
          <fieldset>
            <legend className="mb-2 text-lg font-semibold">¿Cómo trabajas?{chat("modality")}</legend>
            <div className="flex flex-col gap-2">
              {MODALITY_OPTIONS.map((o) => (
                <Choice key={o.value} type="radio" name="modalidad" checked={draft.modality === o.value} onChange={() => onChange({ modality: o.value })} title={o.label} description={o.description} />
              ))}
            </div>
            <FieldError id="modality" error={errors.modality} />
          </fieldset>
        </>
      )}

      {draft.formal === true && (
        <>
          {text("nit", "nit", "NIT o RUT", "Solo números, con o sin dígito de verificación", errors.nit)}
          {text("matricula", "registryNumber", "Matrícula mercantil (opcional)")}
          {text("direccion", "address", "Dirección del local (opcional)")}
        </>
      )}
    </div>
  );
}
