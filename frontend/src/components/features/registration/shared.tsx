import type { RegistrationDraft } from "@/lib/drafts";
import type { RegErrors } from "./validation";

export interface StepProps {
  draft: RegistrationDraft;
  onChange: (patch: Partial<RegistrationDraft>) => void;
  errors: RegErrors;
}

export function FieldError({ id, error }: { id: string; error?: string }) {
  if (!error) return null;
  return (
    <p id={`${id}-error`} role="alert" className="mt-2 text-sm font-semibold text-danger">
      {error}
    </p>
  );
}
