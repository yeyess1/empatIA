import { describedBy, Field, Input } from "@/components/ui/Field";
import { lossLabel, modalityLabel } from "@/lib/catalogs";
import type { RequestDraft } from "@/lib/drafts";
import { SUPPORT_LABEL } from "@/lib/format";
import type { Business } from "@/types";
import { ConsentBox } from "../citizen/ConsentBox";
import { FromChat } from "./FromChat";

export type ContactErrors = Partial<Record<"phone" | "consent", string>>;

interface StepContactProps {
  draft: RequestDraft;
  business?: Business;
  consent: boolean;
  onConsent: (value: boolean) => void;
  onChange: (patch: Partial<RequestDraft>) => void;
  errors: ContactErrors;
}

/** Paso 3 · Contacto y autorización: celular, autorización en lenguaje claro y resumen antes de enviar. */
export function StepContact({ draft, business, consent, onConsent, onChange, errors }: StepContactProps) {
  return (
    <div className="flex flex-col gap-5">
      <Field id="celular" label={<>Celular para avisos<FromChat show={draft.fromChat.includes("phone")} /></>} hint="Te avisamos cómo va tu solicitud." error={errors.phone}>
        <Input
          id="celular"
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          className="tabular"
          placeholder="300 123 4567"
          maxLength={14}
          value={draft.phone}
          onChange={(e) => onChange({ phone: e.target.value.replace(/[^\d ]/g, "") })}
          aria-invalid={errors.phone ? true : undefined}
          aria-describedby={describedBy("celular", true, errors.phone)}
        />
      </Field>

      <ConsentBox id="autorizacion" checked={consent} onChange={onConsent} error={errors.consent}>
        Autorizo que mis datos se usen solo para revisar mi solicitud de apoyo, según la Ley 1581 de 2012. No se
        publicarán con mi nombre.
      </ConsentBox>

      <section aria-labelledby="resumen-titulo" className="rounded-xl border border-border bg-surface p-4">
        <p className="tabular text-xs tracking-wider text-muted uppercase">Resumen · borrador</p>
        <h2 id="resumen-titulo" className="mt-1 font-semibold">Resumen de tu solicitud</h2>
        <dl className="mt-2 flex flex-col gap-1 text-sm">
          <SummaryRow label="Negocio">
            {business ? `${business.name} · ${business.formal ? "Formal" : modalityLabel(business.modality)} · ${business.city}` : "—"}
          </SummaryRow>
          <SummaryRow label="Perdiste">{draft.losses.map(lossLabel).join(", ") || "—"}</SummaryRow>
          <SummaryRow label="Apoyo">{draft.supportType ? SUPPORT_LABEL[draft.supportType] : "—"}</SummaryRow>
          {draft.story && <SummaryRow label="Tu relato">«{draft.story.slice(0, 140)}{draft.story.length > 140 ? "…" : ""}»</SummaryRow>}
        </dl>
      </section>
    </div>
  );
}

function SummaryRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-2">
      <dt className="w-20 shrink-0 text-muted">{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}
