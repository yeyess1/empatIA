// Parte de la entidad (Módulo 2) y el tablero público sobre la API real.
// El access token de Supabase viaja dentro de EntitySession (sessionStorage, ver lib/session.ts).

import { ApiError, apiFetch } from "@/lib/api/client";
import { passwordGrant, type PasswordGrant } from "@/lib/api/supabase-auth";
import { localIso } from "@/lib/format";
import { STORAGE_KEYS } from "@/lib/session";
import type { AttentionItem, BatchField, BatchPreview, DemoRole, EntitySession } from "@/types/entity";
import { comunaMapFromApi, dashboardFromApi, type ApiComunaMap, type ApiDashboard } from "./api-mappers";
import { demoBatchFile } from "./demo-batch";
import type { Repository } from "./repository";

type EntityPart = Pick<
  Repository,
  | "entityLogin"
  | "entityDemoLogin"
  | "getEntityHome"
  | "previewBatch"
  | "confirmBatch"
  | "getDashboard"
  | "getDashboardMap"
>;

interface ApiMyEntity {
  name: string;
  agreement?: { number: string; public_entity_name: string; valid_to: string } | null;
  programs: { id: string; support_types: { code: string }[] }[];
}

interface ApiBatch {
  id: string;
  folio: string;
  confirmed_at: string | null;
  totals: { total: number; ok: number; error: number; duplicate: number };
  file: { headers?: string[] };
  column_mapping: Record<string, string | null>;
  error_rows: { row: number; document_masked: string; messages: string[] }[];
  duplicate_rows: { row: number; document_masked: string; reason: string }[];
  confirmation?: { deliveries_created: number; duplicates_registered: number; duplicates_excluded: number } | null;
}

const FIELDS: BatchField[] = [
  "tipo_documento", "numero_documento", "tipo_apoyo", "valor", "fecha_entrega", "municipio", "zona", "comuna", "programa",
];

function entityToken(): string {
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEYS.entity);
    const token = raw ? (JSON.parse(raw) as EntitySession).token : undefined;
    if (token) return token;
  } catch {
    // sigue abajo
  }
  throw new ApiError(401, "Tu sesión terminó. Vuelve a ingresar.");
}

const OTHER_KINDS: Record<"control" | "admin", Omit<EntitySession, "email" | "token">> = {
  control: { userName: "Procuraduría Provincial", role: "Ente de control", entityName: "Procuraduría Provincial de Pereira", kind: "control" },
  admin: { userName: "Administración", role: "Administrador de la plataforma", entityName: "EmpatIA", kind: "admin" },
};

/** Con el token arma la sesión: /mi-entidad da entidad y convenio; control y admin no tienen entidad (403). */
async function buildSession(grant: PasswordGrant, hint?: DemoRole): Promise<EntitySession> {
  const base = { email: grant.email, token: grant.accessToken };
  const other = hint === "control" || hint === "admin" ? hint : null;
  if (!other) {
    try {
      const me = await apiFetch<ApiMyEntity>("/mi-entidad", { token: grant.accessToken });
      return {
        ...base,
        userName: grant.userName ?? grant.email.split("@")[0],
        role: "Operador(a)",
        entityName: me.name,
        onBehalfOf: me.agreement ? `Encargada de ${me.agreement.public_entity_name}` : undefined,
        agreement: me.agreement ? { number: me.agreement.number, validUntil: me.agreement.valid_to } : undefined,
        kind: "entidad",
      };
    } catch (error) {
      if (!(error instanceof ApiError && error.status === 403)) throw error;
    }
  }
  const kind = other ?? (grant.email.startsWith("admin") ? "admin" : "control");
  return { ...base, ...OTHER_KINDS[kind] };
}

function attention(s: {
  pending_requests: number;
  pending_duplicate_alerts: number;
  open_disputes: number;
  agreement_days_to_expire?: number | null;
}): AttentionItem[] {
  const items: AttentionItem[] = [
    { kind: "solicitudes", count: s.pending_requests, text: "solicitudes ciudadanas por revisar", tag: "Pendiente", tone: "pending", actionLabel: "Ver solicitudes" },
    { kind: "duplicados", count: s.pending_duplicate_alerts, text: "alertas de duplicado sin resolver", tag: "Revisión necesaria", tone: "warning", actionLabel: "Ver alertas" },
    { kind: "disputas", count: s.open_disputes, text: "disputas «No lo recibí»", tag: "Responder en 5 días", tone: "warning", actionLabel: "Ver disputas" },
  ];
  if (s.agreement_days_to_expire != null) {
    items.push({ kind: "convenio", text: `Tu convenio vence en ${s.agreement_days_to_expire} días`, tag: "Próximo vencimiento", tone: "pending", actionLabel: "Ver convenio" });
  }
  return items.filter((i) => i.kind === "convenio" || (i.count ?? 0) > 0);
}

function previewFromApi(b: ApiBatch, fileName: string): BatchPreview {
  const byHeader = new Map(Object.entries(b.column_mapping).filter(([, h]) => h).map(([field, h]) => [h as string, field]));
  return {
    batchId: b.id,
    fileName,
    totalRows: b.totals.total,
    columns: (b.file.headers ?? []).map((header) => {
      const field = byHeader.get(header) as BatchField | undefined;
      return { header, suggested: field && FIELDS.includes(field) ? field : "ignorar" };
    }),
    ready: b.totals.ok,
    errors: b.error_rows.map((r) => ({ row: r.row, doc: r.document_masked, detail: r.messages.join(" · ") })),
    duplicates: b.duplicate_rows.map((r) => ({ row: r.row, doc: r.document_masked, detail: r.reason })),
  };
}

export const apiEntityRepository: EntityPart = {
  async entityLogin(email, password) {
    const grant = await passwordGrant(email, password);
    return grant ? buildSession(grant) : null;
  },

  async entityDemoLogin(role) {
    const response = await fetch("/api/demo-login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role }),
    });
    const data = (await response.json().catch(() => ({}))) as PasswordGrant & { detail?: string };
    if (!response.ok) throw new ApiError(response.status, data.detail ?? "No pudimos entrar con la cuenta de demostración.");
    return buildSession(data, role);
  },

  async getEntityHome() {
    const s = await apiFetch<{
      deliveries: number;
      total_amount_cop: number;
      active_programs: number;
      pending_requests: number;
      pending_duplicate_alerts: number;
      open_disputes: number;
      agreement_days_to_expire?: number | null;
    }>("/mi-entidad/resumen", { token: entityToken() });
    return { deliveries: s.deliveries, amount: s.total_amount_cop, activePrograms: s.active_programs, attention: attention(s) };
  },

  async previewBatch({ name, file }) {
    const token = entityToken();
    const upload = file ?? demoBatchFile();
    // La vista no elige programa: se usa el primero de capital de trabajo de la entidad (o el primero).
    const me = await apiFetch<ApiMyEntity>("/mi-entidad", { token });
    const program = me.programs.find((p) => p.support_types.some((t) => t.code === "working_capital")) ?? me.programs[0];
    const form = new FormData();
    form.set("archivo", upload, upload.name);
    if (program) form.set("program_id", program.id);
    const batch = await apiFetch<ApiBatch>("/lotes", { method: "POST", token, body: form });
    return previewFromApi(batch, name);
  },

  async confirmBatch(batchId, decisions) {
    const b = await apiFetch<ApiBatch>(`/lotes/${encodeURIComponent(batchId)}/confirmar`, {
      method: "POST",
      token: entityToken(),
      body: {
        decisions: decisions.map((d) =>
          d.action === "excluir" ? { row: d.row, action: "exclude" } : { row: d.row, action: "register", justification: d.justification },
        ),
      },
    });
    const c = b.confirmation;
    return {
      folio: b.folio,
      registered: c?.deliveries_created ?? b.totals.ok,
      excluded: (c?.duplicates_excluded ?? 0) + b.totals.error,
      issuedAt: localIso(b.confirmed_at ?? new Date().toISOString()),
    };
  },

  async getDashboard(filters) {
    const d = await apiFetch<ApiDashboard>("/tablero", {
      query: { municipio: filters.municipio, entidad: filters.entidad, tipo: filters.tipo, comuna: filters.comuna },
    });
    return dashboardFromApi(d);
  },

  async getDashboardMap(filters) {
    const d = await apiFetch<ApiComunaMap>("/tablero/mapa", {
      query: { municipio: filters.municipio, entidad: filters.entidad, tipo: filters.tipo, comuna: filters.comuna },
    });
    return comunaMapFromApi(d);
  },
};
