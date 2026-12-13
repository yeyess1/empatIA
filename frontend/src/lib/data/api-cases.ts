// Desplegables de Inicio y fichas de casos de la entidad sobre la API real
// (bandeja, ficha, revisión, alertas, disputas, entregas y programas).

import { ApiError, apiFetch } from "@/lib/api/client";
import { formatDate, formatMillions, formatNumber, localIso } from "@/lib/format";
import type { AttentionCase, DisputeAlert, DuplicateFile, InboxRow, KpiDetail, RequestFile } from "@/types/entity";
import { entityToken } from "./api-entity";
import type { Repository } from "./repository";

type CasesPart = Pick<
  Repository,
  | "getKpiDetail" | "getAttentionCases" | "getInbox" | "getAlerts" | "getRequestFile" | "reviewRequest" | "markDelivered"
  | "getDispute" | "answerDispute" | "getDuplicateAlert" | "cancelDuplicate"
>;

interface ApiInboxItem {
  folio: string; document_masked: string; support_type_label: string; program_name: string | null;
  comuna_name: string; trade_label: string; channel_label: string; status: string; status_label: string; days_waiting: number;
}
interface ApiDispute {
  id: string; delivery_folio: string; document_masked: string; program_name: string; support_type_label: string;
  amount_cop: number | null; delivered_at: string; municipality_name: string; comuna_name: string;
  receipt_code: string | null; citizen_comment: string | null; status_label: string; due_at: string;
  business_days_left: number; overdue: boolean;
}
interface ApiDuplicate { id: string; document_masked: string; support_type_label: string; message: string; created_at: string }
interface ApiNotice { program_name: string | null; count: number; message: string }
interface ApiAlerts { disputes: ApiDispute[]; duplicate_alerts: ApiDuplicate[]; report_notices?: ApiNotice[] }
interface ApiCaseFile {
  folio: string; document_masked: string; status: string; status_label: string; support_type_label: string;
  program_name: string | null; suggested_amount_cop: number | null; municipality_name: string; comuna_name: string;
  channel_label: string; created_at: string; days_waiting: number; narrative: string | null; desired_benefit?: string | null;
  registration: { formality_label: string; modality_label: string | null; trade_label: string; losses: string[]; estimated_loss_label: string };
  checks: { label: string; ok: boolean | null }[];
  checklist: { code: string; label: string }[];
  reviews: { decision_label: string }[];
  chat_trace?: { turn: number; node: string | null; user_text: string | null; events: string[]; model: string | null; latency_ms: number | null; created_at: string }[] | null;
}

const waiting = (days: number) => (days === 0 ? "hoy" : days === 1 ? "hace 1 día" : `hace ${days} días`);
const alerts = () => apiFetch<ApiAlerts>("/alertas", { token: entityToken() });

function disputeFrom(d: ApiDispute): DisputeAlert {
  return {
    businessDaysLeft: d.business_days_left, overdue: d.overdue,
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
    const page = await apiFetch<{ items: { support_type_label: string; program_name: string; amount_cop: number | null; in_kind?: boolean }[]; total: number }>(
      "/entregas", { token, query: { limit: "500" } },
    );
    // Los pesos suman solo las entregas con valor; las en especie se cuentan aparte.
    const groups = new Map<string, { count: number; amount: number; inKind: number }>();
    for (const item of page.items) {
      const key = kind === "entregas" ? item.support_type_label : item.program_name;
      const g = groups.get(key) ?? { count: 0, amount: 0, inKind: 0 };
      groups.set(key, { count: g.count + 1, amount: g.amount + (item.amount_cop ?? 0), inKind: g.inKind + (item.in_kind ? 1 : 0) });
    }
    const money = (g: { amount: number; inKind: number }) =>
      g.inKind ? `${formatMillions(g.amount)} · ${formatNumber(g.inKind)} en especie` : formatMillions(g.amount);
    return {
      rows: [...groups].map(([label, g]) => ({ label, value: kind === "entregas" ? formatNumber(g.count) : money(g) })),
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

  async getInbox(filter) {
    const page = await apiFetch<{ items: ApiInboxItem[]; total: number }>("/bandeja/solicitudes", {
      token: entityToken(), query: { limit: "200", ...(filter === "all" ? {} : { estado: filter }) },
    });
    return {
      total: page.total,
      rows: page.items.map((r): InboxRow => ({
        folio: r.folio, doc: r.document_masked, supportLabel: r.support_type_label, programName: r.program_name ?? undefined,
        comuna: r.comuna_name, tradeLabel: r.trade_label, channelLabel: r.channel_label, status: r.status,
        statusLabel: r.status_label, daysWaiting: r.days_waiting,
      })),
    };
  },

  async getAlerts() {
    const a = await alerts();
    return {
      disputes: a.disputes.map(disputeFrom),
      duplicates: a.duplicate_alerts.map(duplicateFrom),
      reportNotices: (a.report_notices ?? []).map((n) => ({ programName: n.program_name ?? undefined, count: n.count, message: n.message })),
    };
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
      checks: c.checks, narrative: c.narrative ?? undefined, desiredBenefit: c.desired_benefit ?? undefined, checklist: c.checklist,
      decided: c.reviews.at(-1)?.decision_label,
      chatTrace: c.chat_trace?.map((t) => ({
        turn: t.turn, node: t.node ?? undefined, userText: t.user_text ?? undefined, events: t.events ?? [],
        model: t.model ?? undefined, latencyMs: t.latency_ms ?? undefined, createdAt: t.created_at,
      })),
    };
  },

  async reviewRequest(folio, decision, checklist, reason) {
    const out = await apiFetch<{ message: string }>(`/solicitudes/${encodeURIComponent(folio)}/revision`, {
      method: "POST", token: entityToken(), body: { decision, checklist, reason: reason ?? null },
    });
    return out.message;
  },

  async markDelivered(folio) {
    try {
      const out = await apiFetch<{ message: string }>(`/solicitudes/${encodeURIComponent(folio)}/entregar`, {
        method: "POST", token: entityToken(), body: {},
      });
      return { status: "delivered", message: out.message };
    } catch (error) {
      // 409 con alerta: la persona ya recibió este tipo de apoyo (sin revelar quién ni cuánto).
      const alert = error instanceof ApiError ? (error.data as { alert_id?: string; message?: string } | undefined) : undefined;
      if (error instanceof ApiError && error.status === 409 && alert?.alert_id) {
        return { status: "duplicate", message: alert.message ?? error.message, alertId: alert.alert_id };
      }
      throw error;
    }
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
