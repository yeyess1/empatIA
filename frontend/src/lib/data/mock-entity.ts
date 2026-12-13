import { DEMO_FOLIOS, MOCK_ENTITY_HOME, MOCK_ENTITY_USERS, mockBatchPreview } from "@/lib/mocks";
import { MOCK_DISPUTES, MOCK_DUPLICATES, MOCK_KPI_DETAIL, MOCK_REQUESTS, MOCK_REQUEST_TOTAL, mockRequestFile } from "@/lib/mock-cases";
import { formatDate, nowIso } from "@/lib/format";
import type { AttentionCase, EntityHome } from "@/types/entity";
import { delay } from "./mock-store";
import type { Repository } from "./repository";

type EntityPart = Pick<
  Repository,
  | "entityLogin" | "entityDemoLogin" | "getEntityHome" | "previewBatch" | "confirmBatch"
  | "getKpiDetail" | "getAttentionCases" | "getRequestFile" | "reviewRequest" | "markDelivered"
  | "getDispute" | "answerDispute" | "getDuplicateAlert" | "cancelDuplicate"
>;

// Casos resueltos en esta pestaña del navegador: salen de las listas y bajan los contadores.
const resolved = new Map<string, string>();

const waiting = (days: number) => (days === 0 ? "hoy" : days === 1 ? "hace 1 día" : `hace ${days} días`);

function home(): EntityHome {
  const open = {
    solicitudes: MOCK_REQUEST_TOTAL - MOCK_REQUESTS.filter((r) => resolved.has(r.folio)).length,
    duplicados: MOCK_DUPLICATES.filter((d) => !resolved.has(d.id)).length,
    disputas: MOCK_DISPUTES.filter((d) => !resolved.has(d.id)).length,
  };
  return {
    ...MOCK_ENTITY_HOME,
    attention: MOCK_ENTITY_HOME.attention
      .map((a) => (a.kind in open ? { ...a, count: open[a.kind as keyof typeof open] } : a))
      .filter((a) => a.count === undefined || a.count > 0),
  };
}

export const mockEntityRepository: EntityPart = {
  async entityLogin(email) {
    await delay();
    // En la demo cualquier contraseña sirve para las cuentas precargadas.
    // Con la API real esto será Supabase Auth.
    const user = Object.values(MOCK_ENTITY_USERS).find(
      (u) => u.email.toLowerCase() === email.trim().toLowerCase(),
    );
    return user ?? null;
  },

  async entityDemoLogin(role) {
    await delay();
    return MOCK_ENTITY_USERS[role];
  },

  async getEntityHome() {
    await delay();
    return home();
  },

  async getKpiDetail(kind) {
    await delay();
    return MOCK_KPI_DETAIL[kind];
  },

  async getAttentionCases(kind) {
    await delay();
    let cases: AttentionCase[] = [];
    if (kind === "solicitudes") {
      cases = MOCK_REQUESTS.filter((r) => !resolved.has(r.folio)).map((r) => ({
        id: r.folio, folio: r.folio, title: r.supportLabel, doc: r.doc,
        detail: `${r.comuna} · ${r.channelLabel} · ${waiting(r.daysWaiting)}`,
        href: `/entidades/solicitudes/${r.folio}`,
      }));
    } else if (kind === "duplicados") {
      cases = MOCK_DUPLICATES.filter((d) => !resolved.has(d.id)).map((d) => ({
        id: d.id, folio: d.id, title: d.supportLabel, doc: d.doc,
        detail: `Alerta del ${formatDate(d.createdAt.slice(0, 10))}`,
        href: `/entidades/alertas/${d.id}`,
      }));
    } else if (kind === "disputas") {
      cases = MOCK_DISPUTES.filter((d) => !resolved.has(d.id)).map((d) => ({
        id: d.id, folio: d.deliveryFolio, title: d.supportLabel, doc: d.doc,
        detail: `${d.statusLabel} · responde antes del ${formatDate(d.dueAt.slice(0, 10))}`,
        href: `/entidades/disputas/${d.id}`,
      }));
    }
    return cases;
  },

  async getRequestFile(folio) {
    await delay();
    const file = mockRequestFile(folio);
    return file && { ...file, decided: resolved.get(folio) };
  },

  async reviewRequest(folio, decision) {
    await delay();
    const label = decision === "approve" ? "Aprobada" : decision === "reject" ? "Rechazada" : "Información pendiente";
    resolved.set(folio, label);
    return decision === "approve"
      ? "Solicitud aprobada. Ya puedes marcarla como entregada."
      : decision === "reject"
        ? "Solicitud rechazada. La persona verá el motivo en Mi espacio."
        : "Le pedimos más información a la persona. La verá en Mi espacio.";
  },

  async markDelivered(folio) {
    await delay();
    if (resolved.get(folio) !== "Aprobada") throw new Error("Primero aprueba la solicitud.");
    resolved.set(folio, "Entregada");
    const number = String(5000 + MOCK_REQUESTS.findIndex((r) => r.folio === folio) + 1).padStart(6, "0");
    return { status: "delivered", message: `Entrega ENT-2026-${number} creada y ligada a la solicitud.` };
  },

  async getDispute(id) {
    await delay();
    const dispute = MOCK_DISPUTES.find((d) => d.id === id);
    return dispute ? { ...dispute, statusLabel: resolved.get(id) ?? dispute.statusLabel } : null;
  },

  async answerDispute(id, answer) {
    await delay();
    resolved.set(id, answer === "corrected" ? "Corregida" : answer === "acknowledged" ? "Reconocida" : "Respondida");
    return "Enviamos tu respuesta. La persona la verá en Mi espacio y el ente de control puede revisarla.";
  },

  async getDuplicateAlert(id) {
    await delay();
    return MOCK_DUPLICATES.find((d) => d.id === id) ?? null;
  },

  async cancelDuplicate(id) {
    await delay();
    resolved.set(id, "Cancelada");
    return "No se creó el registro. Sumamos un duplicado evitado.";
  },

  async previewBatch(file) {
    await delay();
    return mockBatchPreview(file.name, file.headers);
  },

  async confirmBatch(_batchId, decisions) {
    await delay();
    const preview = mockBatchPreview("lote");
    const accepted = decisions.filter((d) => d.action === "registrar").length;
    return {
      folio: DEMO_FOLIOS.lote,
      registered: preview.ready + accepted,
      excluded: preview.errors.length + (decisions.length - accepted),
      issuedAt: nowIso(),
    };
  },
};
