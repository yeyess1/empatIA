// Borradores compartidos entre formulario y chat (spec · Chat asistido).
// Se guardan en localStorage para no perder nada si se cae la señal.
// Con la API real, además se sincronizan con POST/PATCH /borradores.

import type { City, Loss, LossRange, Modality, ReportKind, SupportType, Trade } from "@/types";
import { saveLocalValue, STORAGE_KEYS } from "./session";

export interface RequestDraft {
  step: number; // 1..3
  businessFolio?: string;
  losses: Loss[];
  supportType?: SupportType;
  /** Beneficio deseado (opcional, máx. 200): viaja como `desired_benefit`. */
  desiredBenefit?: string;
  story: string;
  phone: string;
  /** Campos que llenó el chat: el formulario los marca «desde el chat». */
  fromChat: string[];
}

export const EMPTY_REQUEST_DRAFT: RequestDraft = { step: 1, losses: [], story: "", phone: "", fromChat: [] };

export interface RegistrationDraft {
  step: number; // 1..5
  fullName: string;
  phone: string;
  formal: boolean | null;
  businessName: string;
  trade?: Trade;
  modality?: Modality;
  nit: string;
  registryNumber: string;
  address: string;
  city?: City;
  comuna: string;
  losses: Loss[];
  estimatedLoss?: LossRange;
  /** Apoyo que pide al registrarse: el registro también envía la solicitud. */
  supportType?: SupportType;
  /** Beneficio deseado (opcional, máx. 200): viaja como `desired_benefit`. */
  desiredBenefit?: string;
  /** Comentarios u observaciones: viajan como relato de la solicitud. */
  notes: string;
  fromChat: string[];
}

export const EMPTY_REGISTRATION_DRAFT: RegistrationDraft = {
  step: 1,
  fullName: "",
  phone: "",
  formal: null,
  businessName: "",
  nit: "",
  registryNumber: "",
  address: "",
  comuna: "",
  losses: [],
  notes: "",
  fromChat: [],
};

export interface ReportDraft {
  step: number; // 1..3
  kind?: ReportKind;
  story: string;
  city?: City;
  comuna: string;
  neighborhood: string;
  approxDate: { day: string; month: string; year: string };
  entityId: string;
  programId: string;
  anonymous: boolean;
  deliveryFolio: string;
}

export const EMPTY_REPORT_DRAFT: ReportDraft = {
  step: 1,
  story: "",
  comuna: "",
  neighborhood: "",
  approxDate: { day: "", month: "", year: "" },
  entityId: "",
  programId: "",
  anonymous: true,
  deliveryFolio: "",
};

function read<T>(key: string, empty: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? { ...empty, ...(JSON.parse(raw) as Partial<T>) } : empty;
  } catch {
    return empty;
  }
}

export const readRequestDraft = () => read(STORAGE_KEYS.requestDraft, EMPTY_REQUEST_DRAFT);
export const saveRequestDraft = (draft: RequestDraft | null) => saveLocalValue(STORAGE_KEYS.requestDraft, draft);

export const readRegistrationDraft = () => read(STORAGE_KEYS.registrationDraft, EMPTY_REGISTRATION_DRAFT);
export const saveRegistrationDraft = (draft: RegistrationDraft | null) =>
  saveLocalValue(STORAGE_KEYS.registrationDraft, draft);

export function readReportDraft(): ReportDraft {
  const draft = read(STORAGE_KEYS.reportDraft, EMPTY_REPORT_DRAFT);
  return {
    ...draft,
    approxDate: { ...EMPTY_REPORT_DRAFT.approxDate, ...(draft.approxDate ?? {}) },
  };
}
export const saveReportDraft = (draft: ReportDraft | null) => saveLocalValue(STORAGE_KEYS.reportDraft, draft);

/** Celular colombiano: 10 dígitos que empiezan por 3. */
export function isValidMobile(phone: string): boolean {
  return /^3\d{9}$/.test(phone.replace(/\D/g, ""));
}

/** Largo máximo del «Beneficio deseado» (igual que el backend). */
export const DESIRED_BENEFIT_MAX = 200;
