import type { ReactNode } from "react";
import type { DeliveryContext, DeliveryDraft } from "@/types/delivery";
import type { DeliveryErrors } from "./validation";

export interface StepProps {
  draft: DeliveryDraft;
  ctx: DeliveryContext;
  errors: DeliveryErrors;
  onChange: (patch: Partial<DeliveryDraft>) => void;
}

/** Grupo de opciones con leyenda y error (radios con Choice). */
export function ChoiceGroup({ legend, hint, error, id, children }: { legend: string; hint?: string; error?: string; id: string; children: ReactNode }) {
  return (
    <fieldset aria-describedby={error ? `${id}-error` : undefined} className="flex flex-col gap-2">
      <legend className="mb-1 font-semibold">{legend}</legend>
      {hint && <p className="-mt-1 mb-1 text-sm text-muted">{hint}</p>}
      {children}
      {error && (
        <p id={`${id}-error`} role="alert" className="text-sm font-semibold text-danger">
          {error}
        </p>
      )}
    </fieldset>
  );
}

export function StepHeading({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="mb-5">
      <h2 className="font-serif text-xl font-semibold">{title}</h2>
      {children && <p className="mt-1 text-muted">{children}</p>}
    </div>
  );
}

/** Solo dígitos con separador de miles para mostrar el valor mientras se escribe. */
export function moneyInput(value: string): string {
  const digits = value.replace(/\D/g, "");
  return digits ? Number(digits).toLocaleString("es-CO") : "";
}
