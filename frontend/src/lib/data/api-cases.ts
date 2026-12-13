// Desplegables de Inicio y fichas de casos de la entidad sobre la API real
// (bandeja, ficha, revisión, alertas, disputas, entregas y programas).

import { apiFetch } from "@/lib/api/client";
import { formatDate, formatMillions, formatNumber, localIso } from "@/lib/format";
import type { AttentionCase, DisputeFile, DuplicateFile, KpiDetail, RequestFile } from "@/types/entity";
import { entityToken } from "./api-entity";
import type { Repository } from "./repository";

type CasesPart = Pick<
  Repository,
  | "getKpiDetail" | "getAttentionCases" | "getRequestFile" | "reviewRequest"
  | "getDispute" | "answerDispute" | "getDuplicateAlert" | "cancelDuplicate"
>;

interface ApiInboxItem {
  folio: string; document_masked: string; support_type_label: string;
  comuna_name: string; channel_label: string; days_waiting: number;
}
interface ApiDispute {
  id: string; delivery_folio: string; document_masked: string; program_name: string; support_type_label: string;
  amount_cop: number | null; delivered_at: string; municipality_name: string; comuna_name: string;
  receipt_code: string | null; citizen_comment: string | null; status_label: string; due_at: string;
}
interface ApiDuplicate { id: string; document_masked: string; support_type_label: string; message: string; created_at: string }
interface ApiAlerts { disputes: ApiDispute[]; duplicate_alerts: ApiDuplicate[] }
interface ApiCaseFile {
  folio: string; document_masked: string; status: string; status_label: string; support_type_label: string;
  program_name: string | null; suggested_amount_cop: number | null; municipality_name: string; comuna_name: string;
  channel_label: string; created_at: string; days_waiting: number; narrative: string | null;
  registration: { formality_label: string; modality_label: string | null; trade_label: string; losses: string[]; estimated_loss_label: string };
  checks: { label: string; ok: boolean | null }[];
  checklist: { code: string; label: string }[];
  reviews: { decision_label: string }[];
}

const waiting = (days: number) => (days === 0 ? "hoy" : days === 1 ? "hace 1 día" : `hace ${days} días`);
const alerts = () => apiFetch<ApiAlerts>("/alertas", { token: entityToken() });

function disputeFrom(d: ApiDispute): DisputeFile {
  return {
    id: d.id, deliveryFolio: d.delivery_folio, doc: d.document_masked, programName: d.program_name,
    supportLabel: d.support_type_label, amount: d.amount_cop ?? undefined, deliveredAt: d.delivered_at,
    place: `${d.municipality_name} · ${d.comuna_name}`, receiptCode: d.receipt_code ?? undefined,
    citizenComment: d.citizen_comment ?? undefined, statusLabel: d.status_label, dueAt: localIso(d.due_at),
  };
}

const duplicateFrom = (d: ApiDuplicate): DuplicateFile => ({
  id: d.id, doc: d.document_masked, supportLabel: d.support_type_label, message: d.message, createdAt: localIso(d.created_at),
});

export const apiCasesRepository: CasesPart = {
  async getKpiDetail(kind): Promise<KpiDetail> {
    const token = entityToken();
    if (kind === "programas") {
      const me = await apiFetch<{ programs: { name: string; slots: number | null; valid_to: string | null }[] }>("/mi-entidad", { token });
      return {
        rows: me.programs.map((p) => ({
          label: p.name,
          value: [p.slots != null ? `${formatNumber(p.slots)} cupos` : null, p.valid_to ? `hasta ${formatDate(p.valid_to)}` : null].filter(Boolean).join(" · ") || "Abierto",
        })),
      };
    }
    const page = await apiFetch<{ items: { support_type_label: string; program_name: string; amount_cop: number | null }[]; total: number }>(
      "/entregas", { token, query: { limit: "500" } },
    );
    const groups = new Map<string, { count: number; amount: number }>();
    for (const item of page.items) {
      const key = kind === "entregas" ? item.support_type_label : item.program_name;
      const g = groups.get(key) ?? { count: 0, amount: 0 };
      groups.set(key, { count: g.count + 1, amount: g.amount + (item.amount_cop ?? 0) });
    }
    return {
      rows: [...groups].map(([label, g]) => ({ label, value: kind === "entregas" ? formatNumber(g.count) : formatMillions(g.amount) })),
      note: page.total > page.items.length ? `Calculado con las ${formatNumber(page.items.length)} entregas más recientes.` : undefined,
    };
  },

  async getAttentionCases(kind) {
    if (kind === "solicitudes") {
      const page = await apiFetch<{ items: ApiInboxItem[] }>("/bandeja/solicitudes", { token: entityToken(), query: { estado: "received", limit: "5" } });
      return page.items.map((r): AttentionCase => ({
        id: r.folio, folio: r.folio, title: r.support_type_label, doc: r.document_masked,
        detail: `${r.comuna_name} · ${r.channel_label} · ${waiting(r.days_waiting)}`, href: `/entidades/solicitudes/${r.folio}`,
      }));
    }
    if (kind === "duplicados") {
      return (await alerts()).duplicate_alerts.map((d): AttentionCase => ({
        id: d.id, folio: "Alerta de duplicado", title: d.support_type_label, doc: d.document_masked,
        detail: `Alerta del ${formatDate(localIso(d.created_at).slice(0, 10))}`, href: `/entidades/alertas/${d.id}`,
      }));
    }
    if (kind === "disputas") {
      return (await alerts()).disputes.map((d): AttentionCase => ({
        id: d.id, folio: d.delivery_folio, title: d.support_type_label, doc: d.document_masked,
        detail: `${d.status_label} · responde antes del ${formatDate(localIso(d.due_at).slice(0, 10))}`, href: `/entidades/disputas/${d.id}`,
      }));
    }
    return [];
  },

  async getRequestFile(folio): Promise<RequestFile> {
    const c = await apiFetch<ApiCaseFile>(`/solicitudes/${encodeURIComponent(folio)}/ficha`, { token: entityToken() });
    const reg = c.registration;
    return {
      folio: c.folio, doc: c.document_masked, statusLabel: c.status_label, supportLabel: c.support_type_label,
      programName: c.program_name ?? undefined, suggestedAmount: c.suggested_amount_cop ?? undefined,
      place: `${c.municipality_name} · ${c.comuna_name}`, channelLabel: c.channel_label, createdAt: localIso(c.created_at),
      daysWaiting: c.days_waiting,
      business: [
        { label: "Oficio", value: reg.trade_label },
        { label: "Formalidad", value: reg.formality_label },
        ...(reg.modality_label ? [{ label: "Modalidad", value: reg.modality_label }] : []),
        { label: "Qué perdió", value: reg.losses.join(", ") },
        { label: "Pérdida estimada", value: reg.estimated_loss_label },
      ],
      checks: c.checks, narrative: c.narrative ?? undefined, checklist: c.checklist,
      decided: c.reviews.at(-1)?.decision_label,
    };
  },

  async reviewRequest(folio, decision, checklist, reason) {
    const out = await apiFetch<{ message: string }>(`/solicitudes/${encodeURIComponent(folio)}/revision`, {
      method: "POST", token: entityToken(), body: { decision, checklist, reason: reason ?? null },
    });
    return out.message;
  },

  async getDispute(id) {
    const found = (await alerts()).disputes.find((d) => d.id === id);
    return found ? disputeFrom(found) : null;
  },

  async answerDispute(id, answer, response) {
    const out = await apiFetch<{ message: string }>(`/disputas/${encodeURIComponent(id)}/respuesta`, {
      method: "POST", token: entityToken(), body: { status: answer, response },
    });
    return out.message;
  },

  async getDuplicateAlert(id) {
    const found = (await alerts()).duplicate_alerts.find((d) => d.id === id);
    return found ? duplicateFrom(found) : null;
  },

  async cancelDuplicate(id) {
    const out = await apiFetch<{ message: string }>(`/alertas-duplicado/${encodeURIComponent(id)}/cancelar`, {
      method: "POST", token: entityToken(),
    });
    return out.message;
  },
};
