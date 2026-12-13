// Traducción entre los catálogos del frontend (valores en español) y los de la API (en inglés).
// Para mostrar se prefieren las etiquetas *_label que manda la API.
// Mapeos con pérdida (no hay equivalente exacto en la API) marcados con «≈».

import type {
  Business,
  CitizenSpace,
  DeliveryState,
  DocType,
  Loss,
  LossRange,
  Modality,
  ReportKind,
  ReportStage,
  RequestState,
  SupportType,
  Trade,
} from "@/types";
import type { ComunaGeometry, ComunaMap, Dashboard, DashboardBar, Metric } from "@/types/dashboard";
import { localIso } from "@/lib/format";

export const SUPPORT_TO_API: Record<SupportType, string> = {
  transferencia: "transfer",
  capital_trabajo: "working_capital",
  reposicion_puesto: "repair", // ≈ «Reparación»
  auxilio_arriendo: "rent",
  mercado: "humanitarian_kit", // ≈ «Kit humanitario»
};

const SUPPORT_FROM_API: Record<string, SupportType> = {
  transfer: "transferencia",
  working_capital: "capital_trabajo",
  repair: "reposicion_puesto",
  rent: "auxilio_arriendo",
  humanitarian_kit: "mercado",
  credit: "capital_trabajo", // ≈ (la etiqueta de la API se muestra igual)
  tax_relief: "transferencia", // ≈
};

export const supportFromApi = (value: string): SupportType => SUPPORT_FROM_API[value] ?? "transferencia";

export const TRADE_TO_API: Record<Trade, string> = {
  jugos: "juices",
  frutas: "fruits",
  comidas: "food",
  minutos: "phone_minutes",
  ropa: "clothing",
  otro: "other",
};
const TRADE_FROM_API = Object.fromEntries(Object.entries(TRADE_TO_API).map(([k, v]) => [v, k])) as Record<string, Trade>;

export const MODALITY_TO_API: Record<Modality, string> = {
  ambulante: "ambulant",
  estacionario: "stationary",
  semiestacionario: "semi_stationary",
};

export const LOSS_TO_API: Record<Loss, string> = {
  puesto: "stand",
  mercancia: "merchandise",
  clientela: "customers",
  herramientas: "tools",
  desplazado: "displaced",
  ventas: "customers", // ≈ la API no tiene «ventas»: se registra como clientela
};
const LOSS_FROM_API: Record<string, Loss> = {
  stand: "puesto",
  merchandise: "mercancia",
  customers: "clientela",
  tools: "herramientas",
  displaced: "desplazado",
};

export const lossesToApi = (losses: Loss[]): string[] => [...new Set(losses.map((l) => LOSS_TO_API[l]))];

export const LOSS_RANGE_TO_API: Record<LossRange, string> = {
  menos_1m: "lt_1m",
  "1m_3m": "1m_5m", // ≈ la API usa 1–5 M
  "3m_10m": "5m_20m", // ≈ la API usa 5–20 M
  mas_10m: "gt_20m", // ≈ la API usa > 20 M
};

export const REPORT_KIND_TO_API: Record<ReportKind, string> = {
  no_recibido: "not_received",
  recibio_menos: "other", // ≈
  cobro: "charge",
  intermediario: "intermediary",
  no_afectados: "other", // ≈
  politico: "conditioning",
  discriminacion: "other", // ≈
  otro: "other",
};

const DELIVERY_STATE: Record<string, DeliveryState> = {
  active: "vigente",
  confirmed: "confirmada",
  disputed: "en_disputa",
  cancelled: "cancelada",
};

const REQUEST_STATE: Record<string, RequestState> = {
  received: "recibida",
  missing_evidence: "faltan_pruebas",
  in_review: "en_revision",
  info_pending: "informacion_pendiente",
  approved: "aprobada",
  rejected: "rechazada",
  cancelled: "cancelada",
  delivered: "entregada",
};

const REPORT_STAGE: Record<string, ReportStage> = {
  received: "recibido",
  in_review: "en_revision",
  referred: "remitido",
  closed: "cerrado",
};

/** «CC ****0101» → { docType: "CC", last4: "0101" } */
export function parseMasked(masked: string): { docType: DocType; last4: string } {
  const [docType = "CC", rest = ""] = masked.split(" ");
  return { docType: docType as DocType, last4: rest.replace(/\*/g, "").slice(-4) };
}

/* ---------- Respuestas de la API (solo los campos que usa el front) ---------- */

export interface ApiDelivery {
  folio: string;
  support_type: string;
  support_type_label: string;
  amount_cop: number | null;
  in_kind?: boolean;
  delivered_at: string;
  entity_name: string;
  status: string;
}
export interface ApiRequestItem {
  folio: string;
  status: string;
  support_type: string;
  support_type_label: string;
  created_at: string;
  entity_name?: string | null;
  updated_at?: string | null;
  desired_benefit?: string | null;
  status_note?: string | null;
}
export interface ApiReportItem {
  folio: string;
  kind_label: string;
  status: string;
  created_at: string;
}
export interface ApiProductiveUnit {
  folio: string;
  trade: string;
  trade_label: string;
  comuna: string;
  id?: string | null;
  municipality_code?: string | null;
  losses?: string[];
}
export interface ApiSpace {
  masked: string;
  deliveries: ApiDelivery[];
  requests: ApiRequestItem[];
  reports: ApiReportItem[];
  productive_units: ApiProductiveUnit[];
  session_expires_at: string;
}

const CITY_BY_CODE: Record<string, Business["city"]> = { "66001": "Pereira", "17001": "Manizales", "76001": "Cali" };

export function spaceFromApi(space: ApiSpace): CitizenSpace {
  const { docType, last4 } = parseMasked(space.masked);
  const businesses: Business[] = space.productive_units.map((u) => ({
    folio: u.folio,
    name: u.trade_label, // la API no guarda el nombre del negocio: se muestra el oficio
    formal: false,
    trade: TRADE_FROM_API[u.trade],
    city: CITY_BY_CODE[u.municipality_code ?? ""] ?? "Pereira",
    comuna: u.comuna,
    losses: (u.losses ?? []).map((l) => LOSS_FROM_API[l]).filter(Boolean),
  }));
  return {
    docType,
    last4,
    city: businesses[0]?.city,
    deliveries: space.deliveries.map((d) => ({
      folio: d.folio,
      supportType: supportFromApi(d.support_type),
      supportLabel: d.support_type_label,
      amount: d.amount_cop ?? 0,
      inKind: d.in_kind ?? false,
      entity: d.entity_name,
      date: d.delivered_at.slice(0, 10),
      state: DELIVERY_STATE[d.status] ?? "vigente",
    })),
    requests: space.requests.map((r) => {
      const state = REQUEST_STATE[r.status] ?? "recibida";
      const order = ["recibida", "en_revision", "aprobada", "entregada"];
      const reached = Math.max(order.indexOf(state === "faltan_pruebas" || state === "informacion_pendiente" ? "en_revision" : state), 0);
      return {
        folio: r.folio,
        supportType: supportFromApi(r.support_type),
        supportLabel: r.support_type_label,
        state,
        createdAt: localIso(r.created_at),
        updatedAt: r.updated_at ? localIso(r.updated_at) : undefined,
        desiredBenefit: r.desired_benefit ?? undefined,
        reason: r.status_note ?? undefined,
        reviewingEntity: r.entity_name ?? "Entidad a cargo",
        timeline: ["Recibida", "En revisión", "Aprobada", "Entregada"].map((label, i) => ({
          label,
          date: i === 0 ? r.created_at.slice(0, 10) : i === reached && r.updated_at ? r.updated_at.slice(0, 10) : undefined,
          done: i <= reached,
        })),
      };
    }),
    reports: space.reports.map((r) => ({
      folio: r.folio,
      kind: r.kind_label,
      stage: REPORT_STAGE[r.status] ?? "recibido",
      createdAt: r.created_at.slice(0, 10),
    })),
    businesses,
  };
}

/* ---------- Tablero ---------- */

interface ApiBar {
  key: string;
  label: string;
  people: Metric;
  amount_cop: Metric;
  in_kind_deliveries?: Metric;
}
export interface ApiDashboard {
  summary: string;
  filters: {
    municipio?: string | null;
    municipio_name?: string | null;
    entidad?: string | null;
    entidad_name?: string | null;
    tipo?: string | null;
    comuna?: string | null;
    comuna_name?: string | null;
  };
  options: Record<"municipalities" | "entities" | "support_types", { value: string; label: string }[]> & {
    comunas?: { value: string; label: string }[];
  };
  indicators: Record<
    | "people_supported"
    | "money_delivered_cop"
    | "registered_total"
    | "in_kind_deliveries"
    | "registered_formal"
    | "registered_informal"
    | "registered_without_support"
    | "duplicates_avoided",
    Metric
  > & { affected_attended_pct?: number | null; affected_attended_note: string };
  by_support_type: ApiBar[];
  by_entity: ApiBar[];
  programs: {
    program_id: string;
    name: string;
    entity_name: string;
    budget_cop: number | null;
    delivered_cop: Metric;
    people: Metric;
    executed_pct?: number | null;
  }[];
  comunas: {
    comuna_id: string;
    code: string;
    name: string;
    municipality_code: string;
    municipality_name: string;
    people_supported: Metric;
    amount_cop: Metric;
    registered: Metric;
    registered_without_support: Metric;
  }[];
  privacy_note: string;
}

const bar = (b: ApiBar): DashboardBar => ({ key: b.key, label: b.label, people: b.people, amount: b.amount_cop, inKind: b.in_kind_deliveries });
const NO_IN_KIND: Metric = { value: 0, suppressed: false, display: "0" };

export function dashboardFromApi(d: ApiDashboard): Dashboard {
  const i = d.indicators;
  return {
    summary: d.summary,
    filters: {
      municipio: d.filters.municipio ?? undefined,
      entidad: d.filters.entidad ?? undefined,
      tipo: d.filters.tipo ?? undefined,
      comuna: d.filters.comuna ?? undefined,
    },
    filterLabels: {
      municipio: d.filters.municipio_name ?? undefined,
      entidad: d.filters.entidad_name ?? undefined,
      comuna: d.filters.comuna_name ?? undefined,
    },
    options: {
      municipalities: d.options.municipalities,
      entities: d.options.entities,
      supportTypes: d.options.support_types,
      comunas: d.options.comunas ?? [],
    },
    indicators: {
      peopleSupported: i.people_supported,
      moneyDelivered: i.money_delivered_cop,
      registeredTotal: i.registered_total,
      inKindDeliveries: i.in_kind_deliveries ?? NO_IN_KIND,
      registeredFormal: i.registered_formal,
      registeredInformal: i.registered_informal,
      registeredWithoutSupport: i.registered_without_support,
      duplicatesAvoided: i.duplicates_avoided,
      attendedPct: i.affected_attended_pct ?? null,
      attendedNote: i.affected_attended_note,
    },
    bySupportType: d.by_support_type.map(bar),
    byEntity: d.by_entity.map(bar),
    programs: d.programs.map((p) => ({
      id: p.program_id,
      name: p.name,
      entityName: p.entity_name,
      budget: p.budget_cop,
      delivered: p.delivered_cop,
      people: p.people,
      executedPct: p.executed_pct ?? null,
    })),
    comunas: d.comunas.map((c) => ({
      id: c.comuna_id,
      code: c.code,
      name: c.name,
      municipalityCode: c.municipality_code,
      municipalityName: c.municipality_name,
      peopleSupported: c.people_supported,
      amount: c.amount_cop,
      registered: c.registered,
      registeredWithoutSupport: c.registered_without_support,
    })),
    privacyNote: d.privacy_note,
  };
}

/* ---------- Mapa del tablero (GET /tablero/mapa) ---------- */

export interface ApiComunaMap {
  type: "FeatureCollection";
  features: {
    type: "Feature";
    geometry: ComunaGeometry;
    properties: {
      comuna_id: string;
      name: string;
      municipality_code: string;
      municipality_name: string;
      people_supported: number | null;
      amount_cop: number | null;
      registered: number | null;
      registered_without_support: number | null;
      label: string;
    };
  }[];
}

export function comunaMapFromApi(d: ApiComunaMap): ComunaMap {
  return {
    features: d.features.map(({ geometry, properties: p }) => ({
      id: p.comuna_id,
      name: p.name,
      municipalityCode: p.municipality_code,
      municipalityName: p.municipality_name,
      geometry,
      peopleSupported: p.people_supported,
      amount: p.amount_cop,
      registered: p.registered,
      registeredWithoutSupport: p.registered_without_support,
      label: p.label,
    })),
  };
}
