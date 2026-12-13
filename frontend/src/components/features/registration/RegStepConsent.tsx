import { lossLabel, LOSS_RANGE_OPTIONS, modalityLabel } from "@/lib/catalogs";
import type { RegistrationDraft } from "@/lib/drafts";
import { SUPPORT_LABEL } from "@/lib/format";
import { ConsentBox } from "../citizen/ConsentBox";
import type { RegErrors } from "./validation";

interface Props {
  draft: RegistrationDraft;
  consent: boolean;
  onConsent: (value: boolean) => void;
  errors: RegErrors;
}

/** Paso 5 · Autorización en lenguaje claro y resumen antes de «Registrarme y enviar». */
export function RegStepConsent({ draft, consent, onConsent, errors }: Props) {
  const range = LOSS_RANGE_OPTIONS.find((r) => r.value === draft.estimatedLoss)?.label;
  const notes = draft.notes.trim();
  const rows: [string, string][] = [
    ["Nombre", draft.fullName],
    ["Negocio", `${draft.businessName} · ${draft.formal ? "Formal" : modalityLabel(draft.modality)}`],
    ["Dónde", `${draft.city ?? ""} · Comuna ${draft.comuna}`],
    ["Perdiste", draft.losses.map(lossLabel).join(", ")],
    ["Pérdida", range ?? "—"],
    ["Apoyo", draft.supportType ? SUPPORT_LABEL[draft.supportType] : "—"],
    ["Observ.", notes ? `«${notes.slice(0, 140)}${notes.length > 140 ? "…" : ""}»` : "—"],
  ];
  return (
    <div className="flex flex-col gap-5">
      <section aria-labelledby="resumen-registro" className="rounded-xl border border-border bg-surface p-4">
        <h2 id="resumen-registro" className="font-semibold">Revisa tus datos</h2>
        <dl className="mt-2 flex flex-col gap-1 text-sm">
          {rows.map(([label, value]) => (
            <div key={label} className="flex gap-2">
              <dt className="w-20 shrink-0 text-muted">{label}</dt>
              <dd className="min-w-0 break-words">{value}</dd>
            </div>
          ))}
        </dl>
      </section>
      <ConsentBox id="reg-autorizacion" checked={consent} onChange={onConsent} error={errors.consent}>
        Autorizo que mis datos y los de mi negocio entren al registro único de comerciantes afectados por el sismo y
        que se use mi solicitud de apoyo, según la Ley 1581 de 2012. Solo se usan para los apoyos y no se publican con
        mi nombre.
      </ConsentBox>
    </div>
  );
}
