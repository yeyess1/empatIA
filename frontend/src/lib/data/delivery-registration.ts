// Datos de la Vista 2.6 (registro de una entrega individual), en modo api y mock.
// Va aparte de repository.ts para no chocar con otros cambios en curso; usa el mismo
// NEXT_PUBLIC_DATA_SOURCE. API: GET /mi-entidad, GET /municipios, POST /entregas (409 = duplicado)
// y POST /alertas-duplicado/{id}/cancelar.

import { ApiError, apiFetch } from "@/lib/api/client";
import { COMUNAS } from "@/lib/catalogs";
import { STORAGE_KEYS } from "@/lib/session";
import type {
  DeliveryContext,
  DeliveryDraft,
  DeliveryReceipt,
  DeliverySupportType,
  DuplicateResolution,
  LegalBasis,
  SubmitDeliveryResult,
} from "@/types/delivery";
import type { EntitySession } from "@/types/entity";
import { amountToSave, BENEFICIARY_KINDS, digitsOnly, maskDoc, SUPPORT_LABELS, supportText, ZONES } from "@/lib/delivery-catalog";
import { entityToken } from "./api-entity";
import { delay } from "./mock-store";

// --- API -------------------------------------------------------------------------------------

type Labeled = { code: string; label: string };
type MuniRef = { code: string; name: string };

interface ApiMyEntity {
  name: string;
  legal_basis: LegalBasis | null;
  legal_basis_label: string | null;
  header: string;
  requires_consent: boolean;
  agreement: {
    number: string; public_entity_name: string; valid_to: string; days_to_expire: number;
    scope_municipalities: MuniRef[]; scope_support_types: Labeled[];
  } | null;
  programs: {
    id: string; name: string; support_types: Labeled[]; municipalities: MuniRef[];
    comuna_ids: string[] | null; amount_per_person_cop: number | null; valid_to: string | null;
  }[];
}

interface ApiMunicipality {
  code: string; name: string; department_name: string; comunas: { id: string; name: string }[];
}

interface ApiDelivery {
  folio: string; document_masked: string; beneficiary_kind_label: string; program_name: string;
  support_type_label: string; amount_cop: number | null; in_kind?: boolean; delivered_at: string; department_name: string;
  municipality_name: string; zone_label: string; comuna_name: string; neighborhood: string | null;
  receipt_code: string | null; legal_basis_label: string; legal_header: string; status_label: string;
  duplicate_justification: string | null;
  details?: Record<string, unknown>;
}

interface ApiDuplicate {
  alert_id: string; message: string; support_type_label: string; document_masked: string;
}

const asSupport = (items: Labeled[]) => items.map((s) => ({ code: s.code as DeliverySupportType, label: s.label }));

async function apiContext(): Promise<DeliveryContext> {
  const token = entityToken();
  const [me, munis] = await Promise.all([
    apiFetch<ApiMyEntity>("/mi-entidad", { token }),
    apiFetch<ApiMunicipality[]>("/municipios"),
  ]);
  return {
    entityName: me.name,
    header: me.header,
    legalBasis: me.legal_basis,
    legalBasisLabel: me.legal_basis_label,
    requiresConsent: me.requires_consent,
    agreement: me.agreement && {
      number: me.agreement.number,
      publicEntityName: me.agreement.public_entity_name,
      validTo: me.agreement.valid_to,
      daysToExpire: me.agreement.days_to_expire,
      municipalities: me.agreement.scope_municipalities,
      supportTypes: asSupport(me.agreement.scope_support_types),
    },
    programs: me.programs.map((p) => ({
      id: p.id, name: p.name, supportTypes: asSupport(p.support_types), municipalities: p.municipalities,
      comunaIds: p.comuna_ids, amountPerPerson: p.amount_per_person_cop, validTo: p.valid_to,
    })),
    municipalities: munis.map((m) => ({ code: m.code, name: m.name, department: m.department_name, comunas: m.comunas })),
  };
}

function body(draft: DeliveryDraft, ctx: DeliveryContext, resolution?: DuplicateResolution) {
  const details: Record<string, string | number> = {};
  for (const [key, value] of Object.entries(draft.details)) {
    const v = value.trim();
    if (!v) continue;
    details[key] = key === "monthly_amount_cop" ? Number(digitsOnly(v)) : key === "months" || key === "term_months" ? Number(v) : key === "interest_rate" ? Number(v.replace(",", ".")) : v;
  }
  return {
    program_id: draft.programId,
    beneficiary_kind: draft.beneficiaryKind,
    doc_type: draft.docType,
    doc_number: draft.docNumber.trim(),
    support_type: draft.supportType,
    amount_cop: amountToSave(draft),
    in_kind: draft.inKind,
    delivered_at: draft.deliveredAt,
    details,
    municipality_code: draft.municipalityCode,
    zone: draft.zone,
    comuna_id: draft.comunaId,
    neighborhood: draft.neighborhood.trim() || null,
    receipt_code: draft.receiptCode.trim() || null,
    consent: ctx.requiresConsent
      ? {
          medium: draft.consentMedium.trim(), date: draft.consentDate, support_code: draft.consentCode.trim(),
          collected_by: draft.consentCollectedBy.trim() || null, custody_declared: draft.custodyDeclared,
        }
      : null,
    duplicate_resolution: resolution
      ? { alert_id: resolution.alertId, action: "register", justification: resolution.justification.trim() }
      : null,
  };
}

function isDuplicate(data: unknown): data is ApiDuplicate {
  return typeof data === "object" && data !== null && "alert_id" in data;
}

async function apiSubmit(draft: DeliveryDraft, ctx: DeliveryContext, resolution?: DuplicateResolution): Promise<SubmitDeliveryResult> {
  try {
    const d = await apiFetch<ApiDelivery>("/entregas", { method: "POST", token: entityToken(), body: body(draft, ctx, resolution) });
    const place = [d.department_name, d.municipality_name, d.zone_label, d.comuna_name, d.neighborhood].filter(Boolean).join(" · ");
    return {
      kind: "created",
      receipt: {
        folio: d.folio, documentMasked: d.document_masked, beneficiaryLabel: d.beneficiary_kind_label,
        programName: d.program_name,
        // «Otro» llega con su especificación en details: se muestra «Otro: …».
        supportLabel: typeof d.details?.specification === "string" ? `${d.support_type_label}: ${d.details.specification}` : d.support_type_label,
        amount: d.amount_cop, inKind: d.in_kind ?? false,
        deliveredAt: d.delivered_at, place, receiptCode: d.receipt_code, legalBasisLabel: d.legal_basis_label,
        legalHeader: d.legal_header, statusLabel: d.status_label, justification: d.duplicate_justification,
      },
    };
  } catch (error) {
    if (error instanceof ApiError && error.status === 409 && isDuplicate(error.data)) {
      const a = error.data;
      return { kind: "duplicate", alert: { alertId: a.alert_id, message: a.message, supportLabel: a.support_type_label, documentMasked: a.document_masked } };
    }
    throw error;
  }
}

async function apiCancel(alertId: string): Promise<string> {
  const out = await apiFetch<{ message: string }>(`/alertas-duplicado/${alertId}/cancelar`, { method: "POST", token: entityToken() });
  return out.message;
}

// --- Mock (demo sin API) ---------------------------------------------------------------------

const DEPARTMENTS = { Pereira: ["66001", "Risaralda"], Manizales: ["17001", "Caldas"], Cali: ["76001", "Valle del Cauca"] } as const;

const MOCK_MUNICIPALITIES = (Object.keys(DEPARTMENTS) as (keyof typeof DEPARTMENTS)[]).map((city) => ({
  code: DEPARTMENTS[city][0], name: city, department: DEPARTMENTS[city][1],
  comunas: COMUNAS[city].map((name) => ({ id: `${DEPARTMENTS[city][0]}-${name}`, name })),
}));

const PEREIRA = { code: "66001", name: "Pereira" };
const sup = (code: DeliverySupportType) => ({ code, label: SUPPORT_LABELS[code] });

function program(id: string, name: string, type: DeliverySupportType, amount: number, validTo: string) {
  return { id, name, supportTypes: [sup(type)], municipalities: [PEREIRA], comunaIds: null, amountPerPerson: amount, validTo };
}

const FOUNDATION: DeliveryContext = {
  entityName: "Fundación Ejemplo",
  header: "Fundación Ejemplo · Encargada de la Alcaldía de Pereira · Convenio N.° 045-2026 · Vigente hasta 31/03/2027",
  legalBasis: "A",
  legalBasisLabel: "Ruta A · Encargada por convenio",
  requiresConsent: false,
  agreement: {
    number: "045-2026", publicEntityName: "Alcaldía de Pereira", validTo: "2027-03-31", daysToExpire: 108,
    municipalities: [PEREIRA], supportTypes: [sup("transfer"), sup("humanitarian_kit"), sup("working_capital")],
  },
  programs: [
    program("fe-transfer", "Fundación Ejemplo – Transferencia solidaria Pereira", "transfer", 500_000, "2027-03-31"),
    program("fe-kit", "Fundación Ejemplo – Kit de reactivación para comerciantes", "humanitarian_kit", 300_000, "2027-02-28"),
    program("fe-capital", "Fundación Ejemplo – Capital semilla", "working_capital", 1_500_000, "2027-03-31"),
  ],
  municipalities: MOCK_MUNICIPALITIES,
};

const MAYOR: DeliveryContext = {
  entityName: "Alcaldía de Pereira",
  header: "Alcaldía de Pereira · Entidad pública · Registra a nombre propio",
  legalBasis: "public",
  legalBasisLabel: "Entidad pública · Función legal",
  requiresConsent: false,
  agreement: null,
  programs: [
    program("pei-capital", "Reactívate Pereira – Capital de trabajo", "working_capital", 1_000_000, "2027-03-31"),
    program("pei-kit", "Kit humanitario de emergencia Pereira", "humanitarian_kit", 250_000, "2027-01-31"),
  ],
  municipalities: MOCK_MUNICIPALITIES,
};

/** Apoyos previos de las personas demo (como en el seed): María ya recibió capital y transferencia. */
const previous = new Map<string, Set<string>>([["1088000101", new Set(["working_capital", "transfer"])]]);
const alerts = new Map<string, { doc: string; type: string }>();
let folio = 5013;

function mockSession(): EntitySession | null {
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEYS.entity);
    return raw ? (JSON.parse(raw) as EntitySession) : null;
  } catch {
    return null;
  }
}

async function mockContext(): Promise<DeliveryContext> {
  await delay();
  return mockSession()?.entityName.startsWith("Alcald") ? MAYOR : FOUNDATION;
}

async function mockSubmit(draft: DeliveryDraft, ctx: DeliveryContext, resolution?: DuplicateResolution): Promise<SubmitDeliveryResult> {
  await delay();
  const doc = digitsOnly(draft.docNumber) || draft.docNumber.trim().toUpperCase();
  const type = draft.supportType;
  const masked = maskDoc(draft.docType, doc);
  if (!resolution && previous.get(doc)?.has(type)) {
    const alertId = `mock-${doc}-${type}`;
    alerts.set(alertId, { doc, type });
    return { kind: "duplicate", alert: { alertId, message: "Esta persona ya recibió este tipo de apoyo.", supportLabel: supportText(draft.supportType, draft.details), documentMasked: masked } };
  }
  if (resolution) alerts.delete(resolution.alertId);
  previous.set(doc, (previous.get(doc) ?? new Set()).add(type));
  const muni = ctx.municipalities.find((m) => m.code === draft.municipalityCode);
  const comuna = muni?.comunas.find((c) => c.id === draft.comunaId)?.name;
  const zone = ZONES.find((z) => z.value === draft.zone)?.label;
  const receipt: DeliveryReceipt = {
    folio: `ENT-2026-${String(folio++).padStart(6, "0")}`,
    documentMasked: masked,
    beneficiaryLabel: BENEFICIARY_KINDS.find((b) => b.value === draft.beneficiaryKind)?.label ?? "",
    programName: ctx.programs.find((p) => p.id === draft.programId)?.name ?? "",
    supportLabel: supportText(draft.supportType, draft.details),
    amount: amountToSave(draft),
    inKind: draft.inKind,
    deliveredAt: draft.deliveredAt,
    place: [muni?.department, muni?.name, zone, comuna, draft.neighborhood.trim()].filter(Boolean).join(" · "),
    receiptCode: draft.receiptCode.trim() || null,
    legalBasisLabel: ctx.legalBasisLabel ?? "",
    legalHeader: ctx.header,
    statusLabel: "Registrada",
    justification: resolution?.justification.trim() ?? null,
  };
  return { kind: "created", receipt };
}

async function mockCancel(alertId: string): Promise<string> {
  await delay();
  alerts.delete(alertId);
  return "No se creó el registro. Sumamos un duplicado evitado.";
}

// --- Punto de acceso ---------------------------------------------------------------------------

const api = process.env.NEXT_PUBLIC_DATA_SOURCE === "api";

export const deliveryData = {
  getContext: api ? apiContext : mockContext,
  submit: api ? apiSubmit : mockSubmit,
  cancelAlert: api ? apiCancel : mockCancel,
};
