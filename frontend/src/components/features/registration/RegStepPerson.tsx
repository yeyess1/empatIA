import { describedBy, Field, Input } from "@/components/ui/Field";
import type { RegistrationDraft } from "@/lib/drafts";
import { IdentityFields, type IdentityValue } from "../citizen/IdentityFields";
import type { RegErrors } from "./validation";

interface Props {
  draft: RegistrationDraft;
  identity: IdentityValue;
  onIdentity: (value: IdentityValue) => void;
  onChange: (patch: Partial<RegistrationDraft>) => void;
  errors: RegErrors;
}

/** Paso 1 · Quién eres. Estos datos van a la bóveda cifrada; el documento no se guarda en el celular. */
export function RegStepPerson({ draft, identity, onIdentity, onChange, errors }: Props) {
  return (
    <div className="flex flex-col gap-5">
      <IdentityFields idPrefix="registro" value={identity} onChange={onIdentity} errors={errors} />
      <Field id="nombre" label="Nombre completo" error={errors.fullName}>
        <Input
          id="nombre"
          autoComplete="name"
          value={draft.fullName}
          onChange={(e) => onChange({ fullName: e.target.value })}
          aria-invalid={errors.fullName ? true : undefined}
          aria-describedby={describedBy("nombre", undefined, errors.fullName)}
        />
      </Field>
      <Field id="reg-celular" label="Celular" hint="Para avisarte. No lo publicamos." error={errors.phone}>
        <Input
          id="reg-celular"
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          className="tabular"
          placeholder="300 123 4567"
          maxLength={14}
          value={draft.phone}
          onChange={(e) => onChange({ phone: e.target.value.replace(/[^\d ]/g, "") })}
          aria-invalid={errors.phone ? true : undefined}
          aria-describedby={describedBy("reg-celular", true, errors.phone)}
        />
      </Field>
    </div>
  );
}
