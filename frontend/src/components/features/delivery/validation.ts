// Validación en línea por paso (mismas reglas que services/delivery_rules.py del backend).

import type { DeliveryContext, DeliveryDraft } from "@/types/delivery";
import { DETAIL_FIELDS, digitsOnly } from "@/lib/delivery-catalog";

export type DeliveryErrors = Partial<Record<string, string>>;

export const EARTHQUAKE_DATE = "2026-08-10";

export function todayColombia(): string {
  const now = new Date(Date.now() - 5 * 60 * 60 * 1000);
  return now.toISOString().slice(0, 10);
}

export const EMPTY_DRAFT: DeliveryDraft = {
  programId: "",
  beneficiaryKind: "natural_person",
  docType: "CC",
  docNumber: "",
  minor: false,
  supportType: "",
  amount: "",
  inKind: false,
  deliveredAt: todayColombia(),
  details: {},
  receiptCode: "",
  municipalityCode: "",
  zone: "",
  comunaId: "",
  neighborhood: "",
  consentMedium: "",
  consentDate: "",
  consentCode: "",
  consentCollectedBy: "",
  custodyDeclared: false,
};

function docErrors(draft: DeliveryDraft): string | undefined {
  const raw = draft.docNumber.trim();
  if (!raw) return "Escribe el número de documento.";
  if (draft.docType === "CC") {
    if (!/^[\d.\s-]+$/.test(raw)) return "La cédula solo debe tener números.";
    const n = digitsOnly(raw).length;
    if (n < 5 || n > 10) return "La cédula debe tener entre 5 y 10 dígitos.";
    return undefined;
  }
  const clean = raw.replace(/[^0-9A-Za-z]/g, "");
  if (clean.length < 4 || clean.length > 15) return `El documento ${draft.docType} debe tener entre 4 y 15 letras o números.`;
  return undefined;
}

export function validateStep(step: number, draft: DeliveryDraft, ctx: DeliveryContext): DeliveryErrors {
  const e: DeliveryErrors = {};
  if (step === 1 && !ctx.programs.some((p) => p.id === draft.programId)) e.programId = "Elige el programa de la entrega.";

  if (step === 2) {
    const doc = docErrors(draft);
    if (doc) e.docNumber = doc;
    if (draft.minor) e.minor = "No se registran entregas a menores: registra al adulto responsable del hogar.";
  }

  if (step === 3) {
    if (!draft.supportType) e.supportType = "Elige el tipo de apoyo.";
    const amount = Number(digitsOnly(draft.amount));
    const today = todayColombia();
    if (!draft.deliveredAt) e.deliveredAt = "Indica la fecha de entrega.";
    else if (draft.deliveredAt < EARTHQUAKE_DATE || draft.deliveredAt > today) {
      e.deliveredAt = "La fecha debe estar entre el 10/08/2026 (sismo) y hoy.";
    }
    if (draft.supportType) {
      for (const field of DETAIL_FIELDS[draft.supportType] ?? []) {
        if (field.kind === "amount") {
          // Opcional (kit, reparación, «Otro»): vacío o en especie se guarda sin valor, sin error.
          const empty = !digitsOnly(draft.amount);
          if (field.optional ? !draft.inKind && !empty && !amount : !amount) {
            e.amount = `Escribe el ${field.label.replace(/ \(COP\)$/, "").toLowerCase()} (mayor que cero).`;
          }
          continue;
        }
        const value = (draft.details[field.key] ?? "").trim();
        if (!field.optional && !value) e[`detail.${field.key}`] = field.missing;
        else if (field.maxLength && value.length > field.maxLength) e[`detail.${field.key}`] = `Escribe máximo ${field.maxLength} caracteres.`;
      }
      if (draft.supportType === "rent") {
        const months = Number(draft.details.months);
        if (draft.details.months && (!Number.isInteger(months) || months < 1 || months > 24)) e["detail.months"] = "Los meses deben estar entre 1 y 24.";
        if (draft.details.monthly_amount_cop && !Number(digitsOnly(draft.details.monthly_amount_cop))) e["detail.monthly_amount_cop"] = "El valor mensual debe ser mayor que cero.";
      }
    }
  }

  if (step === 4) {
    if (!draft.municipalityCode) e.municipalityCode = "Elige el municipio.";
    if (!draft.zone) e.zone = "Indica si es zona urbana o rural.";
    if (!draft.comunaId) e.comunaId = "Elige la comuna o localidad.";
  }

  if (step === 5 && ctx.requiresConsent) {
    if (!draft.consentMedium.trim()) e.consentMedium = "Indica el medio de la autorización.";
    if (!draft.consentDate) e.consentDate = "Indica la fecha de la autorización.";
    else if (draft.deliveredAt && draft.consentDate > draft.deliveredAt) e.consentDate = "La autorización debe ser anterior o igual a la fecha de entrega.";
    if (!draft.consentCode.trim()) e.consentCode = "Escribe el código del soporte.";
    if (!draft.custodyDeclared) e.custodyDeclared = "Declara que tu entidad custodia el soporte.";
  }
  return e;
}

/** Ruta A: el convenio cubre municipio, tipo de apoyo y fecha. Devuelve los motivos si no. */
export function agreementProblems(draft: DeliveryDraft, ctx: DeliveryContext): string[] {
  const a = ctx.agreement;
  if (ctx.legalBasis !== "A") return [];
  if (!a) return ["Tu entidad no tiene un convenio vigente."];
  const out: string[] = [];
  if (draft.municipalityCode && !a.municipalities.some((m) => m.code === draft.municipalityCode)) out.push("El convenio no cubre este municipio.");
  // «Otro» no está en el alcance por tipo del convenio: lo cubren el municipio y la vigencia (igual que la API).
  if (draft.supportType && draft.supportType !== "other" && !a.supportTypes.some((s) => s.code === draft.supportType)) out.push("El convenio no cubre este tipo de apoyo.");
  if (draft.deliveredAt && draft.deliveredAt > a.validTo) out.push("La fecha de entrega es posterior a la vigencia del convenio.");
  return out;
}
