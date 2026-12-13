// Adaptador sobre la API FastAPI real (contracts/openapi.json, prefijo /api/v1).
// Llama a las rutas y traduce respuestas ↔ tipos del front; las vistas no se enteran.

import { ApiError, apiFetch } from "@/lib/api/client";
import { localIso } from "@/lib/format";
import { STORAGE_KEYS } from "@/lib/session";
import type { Certificate, CitizenSession, City, ReportEntityOption, ReportProgramOption, SupportType } from "@/types";
import {
  LOSS_RANGE_TO_API,
  lossesToApi,
  MODALITY_TO_API,
  parseMasked,
  REPORT_KIND_TO_API,
  spaceFromApi,
  SUPPORT_TO_API,
  TRADE_TO_API,
  type ApiSpace,
  supportFromApi,
} from "./api-mappers";
import { apiCasesRepository } from "./api-cases";
import { apiEntityRepository } from "./api-entity";
import { apiPresentialRepository } from "./presential";
import type { Repository } from "./repository";

/* ---------- Constancias ----------
 * La API no tiene un GET público por folio (GET /registro/{folio} y /solicitudes/{folio} piden la
 * sesión del ciudadano). Decisión: guardamos en sessionStorage cada constancia emitida en esta pestaña
 * y la leemos de ahí; si no está y hay sesión, se consulta la API con el token. */
const CERTS_KEY = "empatia.constancias";

function readCerts(): Record<string, Certificate> {
  try {
    return JSON.parse(window.sessionStorage.getItem(CERTS_KEY) ?? "{}") as Record<string, Certificate>;
  } catch {
    return {};
  }
}

function keepCert(cert: Certificate): Certificate {
  try {
    window.sessionStorage.setItem(CERTS_KEY, JSON.stringify({ ...readCerts(), [cert.folio]: cert }));
  } catch {
    // Sin almacenamiento: la constancia solo se verá si la API la devuelve.
  }
  return cert;
}

function storedCitizenToken(): string | undefined {
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEYS.citizen);
    return raw ? (JSON.parse(raw) as CitizenSession).token : undefined;
  } catch {
    return undefined;
  }
}

/* ---------- Municipios y comunas (se piden una vez por pestaña) ---------- */
interface ApiMunicipality {
  code: string;
  name: string;
  comunas: { id: string; name: string }[];
}
let municipalities: Promise<ApiMunicipality[]> | null = null;

const normalize = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase();

async function findMunicipality(city: City | string): Promise<ApiMunicipality> {
  municipalities ??= apiFetch<ApiMunicipality[]>("/municipios").catch((e: unknown) => {
    municipalities = null;
    throw e;
  });
  const found = (await municipalities).find((m) => normalize(m.name) === normalize(city));
  if (!found) throw new ApiError(422, `Aún no atendemos ${city} en EmpatIA.`);
  return found;
}

function session(token: string, masked: string, expiresAt: string): CitizenSession {
  return { token, ...parseMasked(masked), expiresAt: new Date(expiresAt).getTime() };
}

interface ApiProgram {
  id: string;
  name: string;
  entity: { id: string; name: string };
  support_types: { value: string; label: string }[];
  comunas?: { id: string; name: string }[] | null;
}

const CITY_CODE: Record<string, string> = { Pereira: "66001", Manizales: "17001", Cali: "76001" };

export const apiRepository: Repository = {
  async consult(input) {
    try {
      const out = await apiFetch<ApiSpace & { citizen_token: string }>("/consulta", {
        method: "POST",
        body: { doc_type: input.docType, doc_number: input.number, issue_date: input.issueDate },
      });
      return { session: session(out.citizen_token, out.masked, out.session_expires_at), space: spaceFromApi(out) };
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) return null; // mismo mensaje exista o no
      throw error;
    }
  },

  async getSpace(token) {
    return spaceFromApi(await apiFetch<ApiSpace>("/mi-espacio", { token }));
  },

  async disputeDelivery(token, deliveryFolio) {
    const out = await apiFetch<{ report_folio: string }>(`/mis-entregas/${encodeURIComponent(deliveryFolio)}/disputa`, {
      method: "POST",
      token,
      body: {},
    });
    return keepCert({ kind: "reporte", folio: out.report_folio, issuedAt: localIso(new Date().toISOString()), title: `No recibí ${deliveryFolio}` });
  },

  async confirmDelivery(token, deliveryFolio) {
    await apiFetch(`/mis-entregas/${encodeURIComponent(deliveryFolio)}/confirmar`, { method: "POST", token });
  },

  async register(input) {
    const municipality = await findMunicipality(input.city);
    const comuna = municipality.comunas.find((c) => normalize(c.name) === normalize(input.comuna));
    if (!comuna) throw new ApiError(422, `No encontramos la comuna «${input.comuna}» en ${input.city}.`);
    const out = await apiFetch<{
      folio: string;
      masked: string;
      created_at: string;
      citizen_token: string;
      session_expires_at: string;
      business: { trade_label: string };
    }>("/registro", {
      method: "POST",
      body: {
        origin: input.origin === "chat" ? "chat" : "form",
        identity: {
          doc_type: input.identity.docType,
          doc_number: input.identity.number,
          issue_date: input.identity.issueDate,
          full_name: input.fullName,
          phone: input.phone,
        },
        business: {
          formality: input.formal ? "formal" : "informal",
          // El formulario ya no pregunta el oficio: va «otro» con el nombre del negocio como descripción.
          trade: TRADE_TO_API[input.trade ?? "otro"],
          trade_other: input.trade && input.trade !== "otro" ? null : input.businessName.slice(0, 80) || "Sin especificar",
          modality: input.modality ? MODALITY_TO_API[input.modality] : null,
          nit: input.nit ?? null,
          mercantile_registration: input.registryNumber ?? null,
          business_address: input.address ?? null,
        },
        location: { municipality_code: municipality.code, comuna_id: comuna.id },
        impact: { losses: lossesToApi(input.losses), estimated_loss_range: LOSS_RANGE_TO_API[input.estimatedLoss] },
        consent: { accepted: true, version: "registro-v1" },
      },
    });
    const certificate = keepCert({
      kind: "registro",
      folio: out.folio,
      issuedAt: localIso(out.created_at),
      ...parseMasked(out.masked),
      title: input.businessName || out.business.trade_label,
    });
    return { certificate, session: session(out.citizen_token, out.masked, out.session_expires_at) };
  },

  async getOpenSupportTypes(city, comuna) {
    const code = CITY_CODE[city];
    if (!code) return null;
    const programs = await apiFetch<ApiProgram[]>("/programas", { query: { municipio: code } });
    const types = new Set<SupportType>();
    for (const p of programs) {
      const covers = !comuna || !p.comunas || p.comunas.some((c) => c.name === comuna);
      if (covers) for (const t of p.support_types) types.add(supportFromApi(t.value));
    }
    return [...types];
  },

  async submitRequest(input) {
    const { token } = input;
    const space = await apiFetch<ApiSpace>("/mi-espacio", { token });
    const unit = space.productive_units.find((u) => u.folio === input.businessFolio);
    if (!unit?.id) throw new ApiError(422, "No encontramos ese negocio en tu registro.");
    const type = SUPPORT_TO_API[input.supportType];
    const programs = await apiFetch<ApiProgram[]>("/programas", {
      query: { municipio: unit.municipality_code ?? undefined, tipo: type },
    });
    // Preferimos el programa de la alcaldía (entidad pública) sobre el de fundaciones.
    const program = programs.find((p) => p.entity.name.startsWith("Alcaldía")) ?? programs[0];
    if (!program) throw new ApiError(404, "Por ahora no hay un programa abierto de ese apoyo en tu ciudad. Elige otro tipo de apoyo.");

    const source = input.origin === "chat" ? "chat" : "form";
    const draft = await apiFetch<{ id: string }>("/borradores", { method: "POST", token, body: { kind: "request", origin: source } });
    await apiFetch(`/borradores/${draft.id}`, {
      method: "PATCH",
      token,
      body: {
        source,
        fields: {
          productive_unit_id: unit.id,
          program_id: program.id,
          support_type: type,
          losses: lossesToApi(input.losses),
          narrative: input.story,
        },
      },
    });
    const out = await apiFetch<{
      folio: string;
      masked: string;
      created_at: string;
      support_type_label: string;
      entity_name: string;
    }>("/solicitudes", {
      method: "POST",
      token,
      body: {
        draft_id: draft.id,
        phone: input.phone,
        consent: { accepted: true, version: "solicitud-v1" },
        ...(input.chatConversationId ? { chat_conversation_id: input.chatConversationId } : {}),
        ...(input.desiredBenefit ? { desired_benefit: input.desiredBenefit } : {}),
      },
    });
    return keepCert({
      kind: "solicitud",
      folio: out.folio,
      issuedAt: localIso(out.created_at),
      ...parseMasked(out.masked),
      title: out.support_type_label,
      entity: out.entity_name,
    });
  },

  async getReportTargets(city) {
    try {
      const municipality = city ? await findMunicipality(city) : undefined;
      const [programsRes, dashboardRes] = await Promise.allSettled([
        apiFetch<ApiProgram[]>("/programas", { query: { municipio: municipality?.code } }),
        apiFetch<{ options: { entities: { value: string; label: string }[] } }>("/tablero", {
          query: { municipio: municipality?.code },
        }),
      ]);
      const entityMap = new Map<string, ReportEntityOption>();
      if (dashboardRes.status === "fulfilled") {
        for (const e of dashboardRes.value.options.entities) entityMap.set(e.value, { id: e.value, name: e.label });
      }
      const programs: ReportProgramOption[] = [];
      if (programsRes.status === "fulfilled") {
        for (const p of programsRes.value) {
          entityMap.set(p.entity.id, { id: p.entity.id, name: p.entity.name });
          programs.push({ id: p.id, name: p.name, entityId: p.entity.id });
        }
      }
      const entities = [...entityMap.values()].sort((a, b) => a.name.localeCompare(b.name, "es"));
      return { entities, programs };
    } catch {
      return { entities: [], programs: [] };
    }
  },

  async createReport(input) {
    // La API pide municipio: sin ciudad se asume Pereira (municipio de la demo).
    const municipality = await findMunicipality(input.city ?? "Pereira");
    const comuna = input.comuna
      ? municipality.comunas.find((c) => normalize(c.name) === normalize(input.comuna!))
      : undefined;
    const withSession = !input.anonymous && Boolean(input.token);
    const out = await apiFetch<{ folio: string; kind_label: string; created_at: string }>("/reportes", {
      method: "POST",
      token: withSession ? input.token : undefined,
      body: {
        kind: REPORT_KIND_TO_API[input.kind],
        municipality_code: municipality.code,
        comuna_id: comuna?.id ?? null,
        neighborhood: input.neighborhood?.trim() || null,
        approx_date: input.approxDate || null,
        reported_entity_id: input.entityId || null,
        reported_program_id: input.programId || null,
        description: input.story,
        is_anonymous: input.anonymous,
        delivery_folio: withSession ? input.deliveryFolio || null : null,
        channel: input.origin === "chat" ? "chat" : "form",
      },
    });
    return keepCert({ kind: "reporte", folio: out.folio, issuedAt: localIso(out.created_at), title: out.kind_label });
  },

  async addReportDetails(input) {
    const out = await apiFetch<{ folio: string; kind_label: string; created_at: string }>(
      `/reportes/${encodeURIComponent(input.reportFolio)}`,
      {
        method: "PATCH",
        token: input.token,
        body: {
          description: input.story || null,
          neighborhood: input.neighborhood ?? null,
          approx_date: input.approxDate ?? null,
        },
      },
    );
    return keepCert({ kind: "reporte", folio: out.folio, issuedAt: localIso(out.created_at), title: out.kind_label });
  },

  async getCertificate(folio) {
    const wanted = folio.trim().toUpperCase();
    const cached = readCerts()[wanted];
    if (cached) return cached;
    const token = storedCitizenToken();
    if (!token) return null;
    try {
      if (wanted.startsWith("SOL-")) {
        const r = await apiFetch<{ folio: string; created_at: string; support_type_label: string; entity_name: string | null }>(
          `/solicitudes/${encodeURIComponent(wanted)}`,
          { token },
        );
        return { kind: "solicitud", folio: r.folio, issuedAt: localIso(r.created_at), title: r.support_type_label, entity: r.entity_name ?? undefined };
      }
      if (wanted.startsWith("REG-")) {
        const r = await apiFetch<{ folio: string; masked: string; created_at: string; business: { trade_label: string } }>(
          `/registro/${encodeURIComponent(wanted)}`,
          { token },
        );
        return { kind: "registro", folio: r.folio, issuedAt: localIso(r.created_at), ...parseMasked(r.masked), title: r.business.trade_label };
      }
      if (wanted.startsWith("REP-")) {
        const r = await apiFetch<{ folio: string; created_at: string; kind_label: string }>(`/reportes/${encodeURIComponent(wanted)}`, { token });
        return { kind: "reporte", folio: r.folio, issuedAt: localIso(r.created_at), title: r.kind_label };
      }
    } catch (error) {
      if (error instanceof ApiError && (error.status === 404 || error.status === 401 || error.status === 403)) return null;
      throw error;
    }
    return null;
  },

  ...apiEntityRepository,
  ...apiPresentialRepository,
  ...apiCasesRepository,
};
