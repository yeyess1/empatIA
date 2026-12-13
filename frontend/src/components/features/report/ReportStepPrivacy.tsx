import Link from "next/link";
import { Lock } from "lucide-react";
import { Choice } from "@/components/ui/Choice";
import { toIsoDate } from "@/components/ui/DateSelect";
import { Field, Select } from "@/components/ui/Field";
import type { CitizenSessionState } from "@/hooks/useCitizenSession";
import { reportKindLabel } from "@/lib/catalogs";
import type { ReportDraft } from "@/lib/drafts";
import { formatDate, maskDocument, SUPPORT_LABEL } from "@/lib/format";
import type { Delivery, ReportTargets } from "@/types";
import { IdentityStep } from "../citizen/IdentityStep";
import type { ReportErrors } from "./validation";

interface Props {
  draft: ReportDraft;
  session: CitizenSessionState;
  deliveries: Delivery[];
  targets: ReportTargets;
  onChange: (patch: Partial<ReportDraft>) => void;
  errors: ReportErrors;
}

/** Paso 3 · Privacidad (anónimo o con datos), entrega opcional y resumen del reporte. */
export function ReportStepPrivacy({ draft, session, deliveries, targets, onChange, errors }: Props) {
  const approxIso = toIsoDate(draft.approxDate);
  const entityName = targets.entities.find((e) => e.id === draft.entityId)?.name;
  const programName = targets.programs.find((p) => p.id === draft.programId)?.name;
  const place = [draft.city, draft.comuna ? `Comuna ${draft.comuna}` : "", draft.neighborhood.trim()]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="flex flex-col gap-5">
      <fieldset>
        <legend className="mb-2 text-lg font-semibold">¿Cómo quieres enviar el reporte?</legend>
        <div className="flex flex-col gap-2">
          <Choice
            type="radio"
            name="report-privacy"
            checked={draft.anonymous}
            onChange={() => onChange({ anonymous: true, deliveryFolio: "" })}
            title="Anónimo"
            description="No guardamos tu nombre ni tu cédula. Te damos un folio para consultarlo."
          />
          <Choice
            type="radio"
            name="report-privacy"
            checked={!draft.anonymous}
            onChange={() => onChange({ anonymous: false })}
            title="Con mis datos"
            description="Lo asociamos a tu cédula para verlo en «Mi espacio» y agregar información después."
          />
        </div>
      </fieldset>

      {!draft.anonymous && session.status === "active" && (
        <div className="flex flex-col gap-4 rounded-xl border border-border bg-surface p-4">
          <p className="text-sm">
            Quedará asociado a tu documento{" "}
            <span className="tabular font-semibold">{maskDocument(session.session.docType, session.session.last4)}</span>.
          </p>
          {deliveries.length > 0 && (
            <Field id="report-delivery" label="¿Se refiere a una entrega tuya? (opcional)">
              <Select
                id="report-delivery"
                value={draft.deliveryFolio}
                onChange={(e) => onChange({ deliveryFolio: e.target.value })}
              >
                <option value="">No se refiere a una entrega específica</option>
                {deliveries.map((d) => (
                  <option key={d.folio} value={d.folio}>
                    {d.folio} · {d.supportLabel ?? SUPPORT_LABEL[d.supportType]} · {d.entity}
                  </option>
                ))}
              </Select>
            </Field>
          )}
        </div>
      )}

      {!draft.anonymous && session.status === "none" && (
        <div className="rounded-xl border border-border bg-surface p-4">
          <p className="mb-4 text-sm text-muted">
            Para asociar el reporte a tus datos, confirma tu documento. Si no estás registrado, elige{" "}
            <strong className="text-foreground">Anónimo</strong> arriba.
          </p>
          <IdentityStep
            idPrefix="reportar"
            submitLabel="Confirmar mi documento"
            notFound={
              <>
                No encontramos un registro con esos datos. Puedes enviarlo como <strong>Anónimo</strong> o{" "}
                <Link href="/registro" className="font-semibold text-primary underline">
                  registrarte primero
                </Link>
                .
              </>
            }
          />
        </div>
      )}

      {errors.identity && (
        <p role="alert" className="text-sm font-semibold text-danger">
          {errors.identity}
        </p>
      )}

      <section aria-labelledby="resumen-reporte" className="rounded-xl border border-border bg-surface p-4">
        <p className="tabular text-xs tracking-wider text-muted uppercase">Resumen · borrador</p>
        <h2 id="resumen-reporte" className="mt-1 font-semibold">
          Resumen de tu reporte
        </h2>
        <dl className="mt-2 flex flex-col gap-1 text-sm">
          <SummaryRow label="Tipo">{draft.kind ? reportKindLabel(draft.kind) : "—"}</SummaryRow>
          <SummaryRow label="Lugar">{place || "—"}</SummaryRow>
          {approxIso && <SummaryRow label="Fecha">{formatDate(approxIso)}</SummaryRow>}
          {entityName && <SummaryRow label="Entidad">{entityName}</SummaryRow>}
          {programName && <SummaryRow label="Programa">{programName}</SummaryRow>}
          <SummaryRow label="Envío">
            {draft.anonymous
              ? "Anónimo"
              : session.status === "active"
                ? `Con tus datos (${maskDocument(session.session.docType, session.session.last4)})`
                : "Con tus datos (falta confirmar)"}
          </SummaryRow>
          {!draft.anonymous && draft.deliveryFolio && (
            <SummaryRow label="Entrega">
              <span className="tabular">{draft.deliveryFolio}</span>
            </SummaryRow>
          )}
          {draft.story.trim() && (
            <SummaryRow label="Relato">
              «{draft.story.trim().slice(0, 140)}
              {draft.story.trim().length > 140 ? "…" : ""}»
            </SummaryRow>
          )}
        </dl>
      </section>

      <p className="flex items-center justify-center gap-2 text-sm text-muted">
        <Lock aria-hidden className="size-4 shrink-0" />
        <span>Tu relato es confidencial y nunca llega a la entidad señalada.</span>
      </p>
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
