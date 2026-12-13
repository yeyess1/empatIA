import type { ReactNode } from "react";
import { CircleCheck, CircleX, Landmark } from "lucide-react";
import { Choice } from "@/components/ui/Choice";
import { describedBy, Field, Input } from "@/components/ui/Field";
import { Notice } from "@/components/ui/Notice";
import { formatDate } from "@/lib/format";
import { supportText } from "@/lib/delivery-catalog";
import { ChoiceGroup, StepHeading, type StepProps } from "./shared";
import { agreementProblems, todayColombia } from "./validation";

/** Paso 5 · Base legal. Ruta A: etiqueta automática y validación del convenio. Ruta B: autorización del titular. */
export function StepLegal(props: StepProps) {
  const { ctx } = props;
  return (
    <>
      <StepHeading title="Base legal de la entrega">Con qué permiso tu entidad registra este dato.</StepHeading>
      <p className="mb-4 inline-flex items-center gap-2 rounded-md border border-primary px-2.5 py-1 font-semibold text-primary">
        <Landmark aria-hidden className="size-4" /> {ctx.legalBasisLabel ?? "Sin base legal"}
      </p>
      {ctx.legalBasis === "A" && <RouteA {...props} />}
      {ctx.legalBasis === "B" && <RouteB {...props} />}
      {ctx.legalBasis === "public" && (
        <Notice title="Entidad pública: registras con tu función legal">No necesitas convenio ni autorización del titular. La etiqueta se pone sola.</Notice>
      )}
      {ctx.legalBasis === null && (
        <Notice tone="error" title="Tu entidad no está habilitada para registrar entregas">Pide al administrador que registre el convenio (Ruta A) o la autorización (Ruta B).</Notice>
      )}
    </>
  );
}

function Check({ ok, children }: { ok: boolean; children: ReactNode }) {
  const Icon = ok ? CircleCheck : CircleX;
  return (
    <li className={`flex items-start gap-2 ${ok ? "" : "font-semibold text-danger"}`}>
      <Icon aria-hidden className={`mt-0.5 size-5 shrink-0 ${ok ? "text-success" : ""}`} />
      <span>{children}</span>
    </li>
  );
}

function RouteA({ draft, ctx, errors }: StepProps) {
  const a = ctx.agreement;
  if (!a) return <Notice tone="error" title="No hay un convenio vigente">Sin convenio no se pueden registrar entregas por Ruta A.</Notice>;
  const muni = ctx.municipalities.find((m) => m.code === draft.municipalityCode)?.name ?? "—";
  const type = supportText(draft.supportType, draft.details);
  const problems = agreementProblems(draft, ctx);
  return (
    <div className="rounded-xl border border-border bg-surface p-4">
      <p className="font-semibold">
        Encargada de {a.publicEntityName} · Convenio N.° <span className="tabular">{a.number}</span>
      </p>
      <ul className="mt-3 flex flex-col gap-2" aria-label="Validación del convenio">
        <Check ok={draft.deliveredAt <= a.validTo && a.validTo >= todayColombia()}>Vigente hasta <span className="tabular">{formatDate(a.validTo)}</span> ({a.daysToExpire} días)</Check>
        <Check ok={a.municipalities.some((m) => m.code === draft.municipalityCode)}>Alcance: cubre el municipio {muni}</Check>
        <Check ok={draft.supportType === "other" || a.supportTypes.some((s) => s.code === draft.supportType)}>Alcance: cubre el apoyo {type}</Check>
      </ul>
      {(problems.length > 0 || errors.agreement) && (
        <p role="alert" className="mt-3 text-sm font-semibold text-danger">{errors.agreement ?? "El convenio no cubre esta entrega. Vuelve y corrige el municipio, el apoyo o la fecha."}</p>
      )}
    </div>
  );
}

function RouteB({ draft, errors, onChange }: StepProps) {
  return (
    <div className="flex flex-col gap-4">
      <p className="text-muted">La persona autorizó el tratamiento de sus datos. Registra la evidencia; el soporte queda en custodia de tu entidad.</p>
      <div className="grid gap-4 md:grid-cols-2">
        <Field id="consentMedium" label="Medio de la autorización" error={errors.consentMedium}>
          <Input id="consentMedium" placeholder="Formato físico firmado" value={draft.consentMedium} onChange={(e) => onChange({ consentMedium: e.target.value })} aria-invalid={Boolean(errors.consentMedium)} aria-describedby={describedBy("consentMedium", null, errors.consentMedium)} />
        </Field>
        <Field id="consentDate" label="Fecha de la autorización" error={errors.consentDate}>
          <Input id="consentDate" type="date" className="tabular" max={draft.deliveredAt || todayColombia()} value={draft.consentDate} onChange={(e) => onChange({ consentDate: e.target.value })} aria-invalid={Boolean(errors.consentDate)} aria-describedby={describedBy("consentDate", null, errors.consentDate)} />
        </Field>
        <Field id="consentCode" label="Código del soporte" error={errors.consentCode}>
          <Input id="consentCode" className="tabular" placeholder="AUT-2026-0153" value={draft.consentCode} onChange={(e) => onChange({ consentCode: e.target.value })} aria-invalid={Boolean(errors.consentCode)} aria-describedby={describedBy("consentCode", null, errors.consentCode)} />
        </Field>
        <Field id="consentCollectedBy" label="Quién la recogió (opcional)">
          <Input id="consentCollectedBy" placeholder="Gestor de campo" value={draft.consentCollectedBy} onChange={(e) => onChange({ consentCollectedBy: e.target.value })} />
        </Field>
      </div>
      <ChoiceGroup id="custodyDeclared" legend="Declaración de custodia" error={errors.custodyDeclared}>
        <Choice type="checkbox" checked={draft.custodyDeclared} onChange={(e) => onChange({ custodyDeclared: e.target.checked })} title="Declaro que mi entidad custodia el soporte de la autorización" description="Pueden pedírtelo en cualquier momento en una auditoría." />
      </ChoiceGroup>
    </div>
  );
}
