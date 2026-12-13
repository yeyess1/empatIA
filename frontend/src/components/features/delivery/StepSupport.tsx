import { ArrowLeftRight, Ellipsis, House, Landmark, Package, Wrench, type LucideIcon } from "lucide-react";
import { Choice } from "@/components/ui/Choice";
import { describedBy, Field, Input, Select, Textarea } from "@/components/ui/Field";
import { formatMoney } from "@/lib/format";
import { amountField, DETAIL_FIELDS, digitsOnly, FORM_SUPPORT_TYPES, IN_KIND_LABEL, SUPPORT_LABELS, supportBlockReason, type DetailField } from "@/lib/delivery-catalog";
import type { DeliveryDraft, DeliverySupportType } from "@/types/delivery";
import { ChoiceGroup, moneyInput, StepHeading, type StepProps } from "./shared";
import { EARTHQUAKE_DATE, todayColombia } from "./validation";

const ICONS: Record<(typeof FORM_SUPPORT_TYPES)[number], LucideIcon> = {
  transfer: ArrowLeftRight,
  rent: House,
  repair: Wrench,
  credit: Landmark,
  humanitarian_kit: Package,
  other: Ellipsis,
};

/** Arriendo: el valor de la entrega es valor mensual × meses. */
function rentTotal(details: Record<string, string>): string {
  const total = Number(digitsOnly(details.monthly_amount_cop ?? "")) * Number(details.months ?? 0);
  return Number.isFinite(total) && total > 0 ? String(total) : "";
}

/** Paso 3 · Apoyo: tipo (6 opciones fijas), solo sus campos (valor y comprobante: transferencia) y fecha. */
export function StepSupport({ draft, ctx, errors, onChange }: StepProps) {
  const program = ctx.programs.find((p) => p.id === draft.programId);
  const fields = (draft.supportType && DETAIL_FIELDS[draft.supportType]) || [];
  const suggested = program?.amountPerPerson ? String(program.amountPerPerson) : "";

  const chooseType = (type: DeliverySupportType) => {
    if (type === draft.supportType) return;
    // Solo se precarga el valor por persona cuando el valor es obligatorio (transferencia, crédito).
    const required = amountField(type)?.optional === false;
    onChange({ supportType: type, details: {}, amount: required ? suggested : "", inKind: false, receiptCode: "" });
  };
  const setDetail = (key: string, value: string) => {
    const details = { ...draft.details, [key]: value };
    onChange(draft.supportType === "rent" ? { details, amount: rentTotal(details) } : { details });
  };

  const renderField = (f: DetailField) =>
    f.kind === "amount" ? (
      <AmountField key="amount" field={f} draft={draft} error={errors.amount} reference={program?.amountPerPerson ?? null} onChange={onChange} />
    ) : (
      <DetailInput key={f.key} field={f} value={draft.details[f.key] ?? ""} error={errors[`detail.${f.key}`]} onChange={(v) => setDetail(f.key, v)} />
    );

  return (
    <>
      <StepHeading title="¿Qué se entregó?">Elige el tipo de apoyo: debajo aparecen solo sus campos.</StepHeading>
      <div className="flex flex-col gap-5">
        <ChoiceGroup id="supportType" legend="Tipo de apoyo" hint="Si el apoyo no está en la lista, elige «Otro» y descríbelo." error={errors.supportType}>
          <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
            {FORM_SUPPORT_TYPES.map((code) => {
              const Icon = ICONS[code];
              const blocked = supportBlockReason(code, ctx);
              return (
                <Choice
                  key={code}
                  type="radio"
                  name="apoyo"
                  value={code}
                  checked={draft.supportType === code}
                  disabled={Boolean(blocked)}
                  onChange={() => chooseType(code)}
                  icon={<Icon aria-hidden className="size-5 shrink-0 text-primary" />}
                  title={SUPPORT_LABELS[code]}
                  description={blocked ?? undefined}
                  className={blocked ? "cursor-not-allowed opacity-60" : ""}
                />
              );
            })}
          </div>
        </ChoiceGroup>

        {draft.supportType && (
          <div className="grid gap-4 rounded-lg border border-divider bg-background p-4 md:grid-cols-2">
            {fields.map(renderField)}
            {draft.supportType === "transfer" && (
              <Field id="receiptCode" label="N.° de comprobante de pago" hint="Evidencia de la transferencia. Recomendado.">
                <Input id="receiptCode" className="tabular" placeholder="RC-2026-1187" value={draft.receiptCode} onChange={(e) => onChange({ receiptCode: e.target.value })} aria-describedby="receiptCode-hint" />
              </Field>
            )}
            {draft.supportType === "rent" && (
              <p className="text-sm md:col-span-2" aria-live="polite">
                Valor total del arriendo: <span className="tabular font-semibold">{draft.amount ? formatMoney(Number(draft.amount)) : "—"}</span>
                <span className="text-muted"> (valor mensual × meses)</span>
              </p>
            )}
          </div>
        )}

        <div className="grid gap-4 md:grid-cols-2">
          <Field id="deliveredAt" label="Fecha de entrega" error={errors.deliveredAt}>
            <Input id="deliveredAt" type="date" className="tabular" min={EARTHQUAKE_DATE} max={todayColombia()} value={draft.deliveredAt} onChange={(e) => onChange({ deliveredAt: e.target.value })} aria-invalid={Boolean(errors.deliveredAt)} aria-describedby={describedBy("deliveredAt", null, errors.deliveredAt)} />
          </Field>
        </div>
      </div>
    </>
  );
}

/**
 * Valor de la entrega. Obligatorio: precargado con el valor por persona del programa. Opcional (kit,
 * reparación, «Otro»): vacío, con la referencia del programa en gris y la casilla «en especie», que
 * deshabilita y vacía el campo.
 */
function AmountField({ field, draft, error, reference, onChange }: {
  field: DetailField; draft: DeliveryDraft; error?: string; reference: number | null; onChange: StepProps["onChange"];
}) {
  const optional = Boolean(field.optional);
  const hint = reference
    ? optional ? `Referencia del programa: ${formatMoney(reference)} por persona.` : `Valor por persona del programa: ${formatMoney(reference)}`
    : undefined;
  return (
    <div className="flex flex-col gap-2">
      <Field id="amount" label={optional ? `${field.label} · opcional` : field.label} hint={hint} error={error}>
        <Input
          id="amount"
          className="tabular disabled:cursor-not-allowed disabled:opacity-60"
          inputMode="numeric"
          disabled={draft.inKind === true}
          value={moneyInput(draft.amount)}
          onChange={(e) => onChange({ amount: e.target.value.replace(/\D/g, "") })}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy("amount", hint, error)}
        />
      </Field>
      {optional && (
        <Choice
          type="checkbox"
          id="inKind"
          checked={draft.inKind === true}
          onChange={(e) => onChange({ inKind: e.target.checked, amount: "" })}
          title={IN_KIND_LABEL}
        />
      )}
    </div>
  );
}

function DetailInput({ field, value, error, onChange }: { field: DetailField; value: string; error?: string; onChange: (v: string) => void }) {
  const id = `detail-${field.key}`;
  const label = field.optional ? `${field.label} (opcional)` : field.label;
  const hint = field.maxLength ? `Máximo ${field.maxLength} caracteres · llevas ${value.length}.` : undefined;
  const common = { id, "aria-invalid": Boolean(error), "aria-describedby": describedBy(id, hint, error) };
  const wide = field.kind === "textarea" || field.wide ? "md:col-span-2" : "";
  return (
    <Field id={id} label={label} hint={hint} error={error} className={wide}>
      {field.kind === "select" ? (
        <Select {...common} value={value} onChange={(e) => onChange(e.target.value)}>
          <option value="">Elige una opción</option>
          {field.options?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </Select>
      ) : field.kind === "textarea" ? (
        <Textarea {...common} maxLength={field.maxLength} placeholder={field.placeholder} value={value} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <Input
          {...common}
          className={field.kind === "text" ? "" : "tabular"}
          inputMode={field.kind === "money" ? "numeric" : field.kind === "number" ? "decimal" : "text"}
          maxLength={field.maxLength}
          placeholder={field.placeholder}
          value={field.kind === "money" ? moneyInput(value) : value}
          onChange={(e) => onChange(field.kind === "money" ? e.target.value.replace(/\D/g, "") : e.target.value)}
        />
      )}
    </Field>
  );
}
