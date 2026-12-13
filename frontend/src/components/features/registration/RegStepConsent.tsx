import { lossLabel, LOSS_RANGE_OPTIONS, modalityLabel, TRADE_OPTIONS } from "@/lib/catalogs";
import type { RegistrationDraft } from "@/lib/drafts";
import { ConsentBox } from "../citizen/ConsentBox";
import type { RegErrors } from "./validation";

interface Props {
  draft: RegistrationDraft;
  consent: boolean;
  onConsent: (value: boolean) => void;
  errors: RegErrors;
}

/** Paso 5 · Autorización en lenguaje claro y resumen antes de «Registrarme». */
export function RegStepConsent({ draft, consent, onConsent, errors }: Props) {
  const trade = TRADE_OPTIONS.find((t) => t.value === draft.trade)?.label;
  const range = LOSS_RANGE_OPTIONS.find((r) => r.value === draft.estimatedLoss)?.label;
  const rows: [string, string][] = [
    ["Nombre", draft.fullName],
    ["Negocio", `${draft.businessName} · ${draft.formal ? "Formal" : `${modalityLabel(draft.modality)}${trade ? `, ${trade.toLowerCase()}` : ""}`}`],
    ["Dónde", `${draft.city ?? ""} · Comuna ${draft.comuna}`],
    ["Perdiste", draft.losses.map(lossLabel).join(", ")],
    ["Pérdida", range ?? "—"],
  ];
  return (
    <div className="flex flex-col gap-5">
      <section aria-labelledby="resumen-registro" className="rounded-xl border border-border bg-surface p-4">
        <h2 id="resumen-registro" className="font-semibold">Revisa tus datos</h2>
        <dl className="mt-2 flex flex-col gap-1 text-sm">
          {rows.map(([label, value]) => (
            <div key={label} className="flex gap-2">
              <dt className="w-20 shrink-0 text-muted">{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </section>
      <ConsentBox id="reg-autorizacion" checked={consent} onChange={onConsent} error={errors.consent}>
        Autorizo que mis datos y los de mi negocio entren al registro único de comerciantes afectados por el sismo,
        según la Ley 1581 de 2012. Solo se usan para los apoyos y no se publican con mi nombre.
      </ConsentBox>
    </div>
  );
}
