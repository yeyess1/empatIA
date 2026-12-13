import { isValidMobile, type RegistrationDraft } from "@/lib/drafts";
import { validateIdentity, type IdentityValue } from "../citizen/IdentityFields";

export type RegErrors = Partial<
  Record<
    | "number" | "holderNumber" | "date" | "fullName" | "phone"
    | "formal" | "businessName" | "modality" | "nit"
    | "city" | "comuna" | "losses" | "estimatedLoss" | "supportType" | "notes" | "consent",
    string
  >
>;

export const REG_TITLES = ["Quién eres", "Tu negocio", "Dónde trabajas", "Qué te pasó y qué necesitas", "Autorización"];

export function validateRegistrationStep(
  step: number,
  draft: RegistrationDraft,
  identity: IdentityValue,
  consent: boolean,
): RegErrors {
  const e: RegErrors = {};
  if (step === 1) {
    Object.assign(e, validateIdentity(identity).errors);
    if (draft.fullName.trim().split(/\s+/).length < 2) e.fullName = "Escribe tu nombre y tu apellido.";
    if (!isValidMobile(draft.phone)) e.phone = "Escribe un celular de 10 números que empiece por 3.";
  }
  if (step === 2) {
    if (draft.formal === null) e.formal = "Elige si tu negocio es formal o informal.";
    if (draft.businessName.trim().length < 3) e.businessName = "Ponle un nombre corto a tu negocio.";
    if (draft.formal === false && !draft.modality) e.modality = "Elige cómo trabajas.";
    if (draft.formal === true && !/^\d{6,10}(-?\d)?$/.test(draft.nit.replace(/[.\s]/g, ""))) e.nit = "Escribe el NIT o RUT, solo números.";
  }
  if (step === 3) {
    if (!draft.city) e.city = "Elige tu ciudad.";
    if (!draft.comuna) e.comuna = "Elige tu comuna. Es obligatoria.";
  }
  if (step === 4) {
    if (draft.losses.length === 0) e.losses = "Marca al menos una cosa.";
    if (!draft.estimatedLoss) e.estimatedLoss = "Elige un rango aproximado.";
    if (!draft.supportType) e.supportType = "Elige el apoyo que necesitas.";
    if (draft.notes.trim().length < 10) e.notes = "Cuéntanos un poco más (al menos 10 letras).";
  }
  if (step === 5 && !consent) e.consent = "Para registrarte, marca la autorización.";
  return e;
}
