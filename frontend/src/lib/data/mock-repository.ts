import { DEMO_FOLIOS, MOCK_PEOPLE } from "@/lib/mocks";
import { reportKindLabel } from "@/lib/catalogs";
import { nowIso, SUPPORT_LABEL } from "@/lib/format";
import type { Certificate, CitizenSession, CitizenSpace, Report, RequestState, SupportRequest } from "@/types";
import { mockDashboard, mockDashboardMap } from "./mock-dashboard";
import { mockEntityRepository } from "./mock-entity";
import { mockPresentialRepository } from "./presential";
import { changesFor, decisionFor, delay, readStore, updateStore } from "./mock-store";
import type { Repository } from "./repository";

const SESSION_MINUTES = 15;

function findPerson(docType: string, number: string) {
  return MOCK_PEOPLE.find((p) => p.docType === docType && p.number === number);
}

function numberFromToken(token: string): string {
  return token.replace(/^mock\./, "");
}

function makeSession(docType: CitizenSession["docType"], number: string): CitizenSession {
  return {
    token: `mock.${number}`,
    docType,
    last4: number.slice(-4),
    expiresAt: Date.now() + SESSION_MINUTES * 60_000,
  };
}

/** El primer folio de cada tipo es el del guion de la demo; los siguientes suben de 1 en 1. */
function nextFolio(base: string, kind: Certificate["kind"]): string {
  const issued = Object.values(readStore().certificates).filter((c) => c.kind === kind).length;
  if (issued === 0) return base;
  const match = base.match(/^(.*-)(\d+)$/);
  if (!match) return base;
  const next = String(Number(match[2]) + issued).padStart(match[2].length, "0");
  return `${match[1]}${next}`;
}

function buildSpace(number: string): CitizenSpace {
  const base = MOCK_PEOPLE.find((p) => p.number === number)?.space;
  const changes = changesFor(readStore(), number);
  const space: CitizenSpace = base
    ? structuredClone(base)
    : { docType: "CC", last4: number.slice(-4), deliveries: [], requests: [], reports: [], businesses: [] };
  space.businesses.push(...changes.businesses);
  space.requests.unshift(...changes.requests);
  space.reports.unshift(...changes.reports);
  space.deliveries = space.deliveries.map((d) =>
    changes.disputed.includes(d.folio)
      ? { ...d, state: "en_disputa" }
      : changes.confirmed?.includes(d.folio)
        ? { ...d, state: "confirmada" }
        : d,
  );
  space.requests = space.requests.map(applyDecision);
  return space;
}

/** Etiqueta de decisión de la entidad (mock-entity) → estado que ve la persona. */
const DECIDED_STATE: Record<string, RequestState> = {
  Aprobada: "aprobada",
  Rechazada: "rechazada",
  "Información pendiente": "informacion_pendiente",
  Entregada: "entregada",
};

/** La entidad decidió en esta demo: la solicitud muestra el estado, la fecha y el motivo. */
function applyDecision(request: SupportRequest): SupportRequest {
  const decision = decisionFor(request.folio);
  const state = decision && DECIDED_STATE[decision.label];
  if (!decision || !state) return request;
  const day = decision.at.slice(0, 10);
  const reached = state === "entregada" ? 3 : state === "aprobada" ? 2 : 1;
  return {
    ...request,
    state,
    updatedAt: decision.at,
    reason: decision.reason ?? request.reason,
    timeline: request.timeline.map((step, i) => ({
      ...step,
      done: step.done || i <= reached,
      date: step.date ?? (i <= reached && i > 0 ? day : undefined),
    })),
  };
}

function saveCertificate(certificate: Certificate) {
  updateStore((store) => {
    store.certificates[certificate.folio] = certificate;
  });
}

export const mockRepository: Repository = {
  async consult({ docType, number, issueDate }) {
    await delay();
    const person = findPerson(docType, number);
    const registeredDate = readStore().people[number]?.issueDate;
    const matches = person ? person.issueDate === issueDate : registeredDate === issueDate;
    if (!matches) return null;
    const session = makeSession(docType, number);
    return { session, space: buildSpace(number) };
  },

  async getSpace(token) {
    await delay();
    return buildSpace(numberFromToken(token));
  },

  async disputeDelivery(token, deliveryFolio) {
    await delay();
    const number = numberFromToken(token);
    const folio = nextFolio(DEMO_FOLIOS.reporte, "reporte");
    const report: Report = { folio, kind: "Apoyo registrado que no recibí", stage: "recibido", createdAt: nowIso().slice(0, 10) };
    updateStore((store) => {
      const changes = changesFor(store, number);
      changes.disputed.push(deliveryFolio);
      changes.reports.unshift(report);
    });
    const certificate: Certificate = { kind: "reporte", folio, issuedAt: nowIso(), title: `No recibí ${deliveryFolio}` };
    saveCertificate(certificate);
    return certificate;
  },

  async confirmDelivery(token, deliveryFolio) {
    await delay();
    const number = numberFromToken(token);
    updateStore((store) => {
      const changes = changesFor(store, number);
      changes.confirmed = [...(changes.confirmed ?? []), deliveryFolio];
    });
  },

  async register(input) {
    await delay();
    const { docType, number } = input.identity;
    const folio = nextFolio(DEMO_FOLIOS.registro, "registro");
    updateStore((store) => {
      const changes = changesFor(store, number);
      if (!findPerson(docType, number)) changes.issueDate = input.identity.issueDate;
      changes.businesses.push({
        folio,
        name: input.businessName,
        formal: input.formal,
        trade: input.trade,
        modality: input.modality,
        nit: input.nit,
        city: input.city,
        comuna: input.comuna,
        losses: input.losses,
      });
    });
    const certificate: Certificate = {
      kind: "registro",
      folio,
      issuedAt: nowIso(),
      docType,
      last4: number.slice(-4),
      title: input.businessName,
    };
    saveCertificate(certificate);
    return { certificate, session: makeSession(docType, number) };
  },

  async getOpenSupportTypes() {
    return null; // datos de ejemplo: se muestran todos los tipos
  },

  async submitRequest(input) {
    await delay();
    const number = numberFromToken(input.token);
    const folio = nextFolio(DEMO_FOLIOS.solicitud, "solicitud");
    const createdAt = nowIso();
    const request: SupportRequest = {
      folio,
      supportType: input.supportType,
      state: "recibida",
      createdAt,
      updatedAt: createdAt,
      ...(input.desiredBenefit ? { desiredBenefit: input.desiredBenefit } : {}),
      reviewingEntity: "Alcaldía de Pereira",
      timeline: [
        { label: "Recibida", date: createdAt.slice(0, 10), done: true },
        { label: "En revisión", done: false },
        { label: "Aprobada", done: false },
        { label: "Entregada", done: false },
      ],
    };
    updateStore((store) => {
      changesFor(store, number).requests.unshift(request);
    });
    const certificate: Certificate = {
      kind: "solicitud",
      folio,
      issuedAt: createdAt,
      docType: "CC",
      last4: number.slice(-4),
      title: SUPPORT_LABEL[input.supportType],
      entity: "Alcaldía de Pereira",
    };
    saveCertificate(certificate);
    return certificate;
  },

  async getReportTargets(city) {
    await delay();
    const entities = [
      ...(city === "Manizales"
        ? [{ id: "ent-alcaldia-manizales", name: "Alcaldía de Manizales" }]
        : city === "Cali"
          ? [{ id: "ent-alcaldia-cali", name: "Alcaldía de Cali" }]
          : [{ id: "ent-alcaldia-pereira", name: "Alcaldía de Pereira" }]),
      { id: "ent-fundacion-z", name: "Fundación Z" },
      { id: "ent-fundacion-ejemplo", name: "Fundación Ejemplo" },
    ];
    const programs = [
      ...(city === "Manizales"
        ? [{ id: "prog-arriendo-manizales", name: "Auxilio de arriendo Manizales", entityId: "ent-alcaldia-manizales" }]
        : city === "Cali"
          ? [{ id: "prog-reactivate-cali", name: "Reactívate Cali", entityId: "ent-alcaldia-cali" }]
          : [{ id: "prog-reactivate-pereira", name: "Reactívate Pereira – Capital de trabajo", entityId: "ent-alcaldia-pereira" }]),
      { id: "prog-apoyo-fundacion-z", name: "Apoyo de emergencia – Fundación Z", entityId: "ent-fundacion-z" },
    ];
    return { entities, programs };
  },

  async createReport(input) {
    await delay();
    const folio = nextFolio(DEMO_FOLIOS.reporte, "reporte");
    const kindTitle = reportKindLabel(input.kind);
    const certificate: Certificate = { kind: "reporte", folio, issuedAt: nowIso(), title: kindTitle };
    if (input.token && !input.anonymous) {
      const number = numberFromToken(input.token);
      updateStore((store) => {
        changesFor(store, number).reports.unshift({
          folio,
          kind: kindTitle,
          stage: "recibido",
          createdAt: certificate.issuedAt.slice(0, 10),
        });
      });
    }
    saveCertificate(certificate);
    return certificate;
  },

  async addReportDetails(input) {
    await delay();
    const stored = readStore().certificates[input.reportFolio];
    const certificate: Certificate = stored ?? {
      kind: "reporte",
      folio: input.reportFolio,
      issuedAt: nowIso(),
      title: "Reporte de irregularidad",
    };
    saveCertificate(certificate);
    return certificate;
  },

  async getCertificate(folio) {
    await delay();
    const wanted = folio.trim().toUpperCase();
    const stored = readStore().certificates[wanted];
    if (stored) return stored;
    for (const person of MOCK_PEOPLE) {
      const request = person.space.requests.find((r) => r.folio === wanted);
      if (request) {
        return {
          kind: "solicitud",
          folio: request.folio,
          issuedAt: request.createdAt,
          docType: person.docType,
          last4: person.space.last4,
          title: SUPPORT_LABEL[request.supportType],
          entity: request.reviewingEntity,
        };
      }
    }
    return null;
  },

  async getDashboard(filters) {
    await delay();
    return mockDashboard(filters);
  },

  async getDashboardMap(filters) {
    await delay();
    return mockDashboardMap(filters);
  },

  ...mockEntityRepository,
  ...mockPresentialRepository,
};
