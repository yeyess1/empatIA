import { toIsoDate, type DateParts } from "@/components/ui/DateSelect";
import type { ReportDraft } from "@/lib/drafts";

export const REPORT_TITLES = ["Qué pasó", "Dónde y cuándo", "Cómo enviarlo"] as const;

export type ReportErrors = Partial<Record<"kind" | "story" | "city" | "approxDate" | "identity", string>>;

function validateApproxDate(parts: DateParts): string | undefined {
  const filled = [parts.day, parts.month, parts.year].filter(Boolean).length;
  if (filled === 0) return undefined;
  if (filled < 3) return "Completa día, mes y año, o deja la fecha vacía.";
  if (!toIsoDate(parts)) return "Esa fecha no existe. Revisa el día y el mes.";
  return undefined;
}

export function validateReportStep(step: number, draft: ReportDraft, hasCitizenSession: boolean): ReportErrors {
  const errors: ReportErrors = {};
  if (step === 1) {
    if (!draft.kind) errors.kind = "Elige qué irregularidad quieres reportar.";
    if (draft.story.trim().length < 10) errors.story = "Cuéntanos un poco más (al menos 10 letras).";
  }
  if (step === 2) {
    if (!draft.city) errors.city = "Elige la ciudad donde pasó.";
    const dateError = validateApproxDate(draft.approxDate);
    if (dateError) errors.approxDate = dateError;
  }
  if (step === 3 && !draft.anonymous && !hasCitizenSession) {
    errors.identity = "Confirma tu documento arriba o elige enviar el reporte como anónimo.";
  }
  return errors;
}
