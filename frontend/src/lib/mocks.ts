// Datos de ejemplo de la demo. TODOS son sintéticos y ficticios (docs/producto/03-flujos-demo.md).
// Solo los usa lib/data/mock-repository.ts; las vistas nunca importan este archivo.

import type { BatchPreview, DemoRole, EntityHome, EntitySession } from "@/types/entity";
import type { Business, CitizenSpace, DocType, IsoDate } from "@/types";

export interface MockPerson {
  alias: string;
  docType: DocType;
  number: string;
  issueDate: IsoDate;
  space: CitizenSpace;
}

const mariaBusiness: Business = {
  folio: "REG-2026-000311",
  name: "Frutas picadas",
  formal: false,
  trade: "frutas",
  modality: "estacionario",
  city: "Pereira",
  comuna: "Centro",
  losses: ["puesto", "mercancia"],
};

export const MOCK_PEOPLE: MockPerson[] = [
  {
    alias: "María",
    docType: "CC",
    number: "1088000101",
    issueDate: "2005-03-14",
    space: {
      docType: "CC",
      last4: "0101",
      firstName: "María",
      city: "Pereira",
      deliveries: [
        {
          folio: "ENT-2026-004512",
          supportType: "transferencia",
          amount: 1_000_000,
          entity: "Alcaldía de Pereira",
          date: "2026-09-15",
          state: "vigente",
        },
        {
          folio: "ENT-2026-004987",
          supportType: "transferencia",
          amount: 1_000_000,
          entity: "Fundación Z",
          date: "2026-10-02",
          state: "vigente",
        },
      ],
      requests: [
        {
          folio: "SOL-2026-000098",
          supportType: "reposicion_puesto",
          state: "en_revision",
          createdAt: "2026-11-12T09:20",
          reviewingEntity: "Alcaldía de Pereira",
          timeline: [
            { label: "Recibida", date: "2026-11-12", done: true },
            { label: "En revisión", date: "2026-11-14", done: true },
            { label: "Aprobada", done: false },
            { label: "Entregada", done: false },
          ],
        },
      ],
      reports: [],
      businesses: [mariaBusiness],
    },
  },
  {
    alias: "Jorge",
    docType: "CC",
    number: "1088000202",
    issueDate: "2010-07-02",
    space: {
      docType: "CC",
      last4: "0202",
      firstName: "Jorge",
      city: "Pereira",
      deliveries: [],
      requests: [],
      reports: [],
      businesses: [],
    },
  },
  {
    alias: "Luz Dary",
    docType: "CC",
    number: "1053000303",
    issueDate: "1998-11-20",
    space: {
      docType: "CC",
      last4: "0303",
      firstName: "Luz Dary",
      city: "Manizales",
      deliveries: [
        {
          folio: "ENT-2026-003310",
          supportType: "auxilio_arriendo",
          amount: 357_000,
          entity: "Alcaldía de Manizales",
          date: "2026-09-28",
          state: "vigente",
        },
      ],
      requests: [],
      reports: [],
      businesses: [],
    },
  },
];

/** Folios fijos de la demo (03-flujos-demo.md). */
export const DEMO_FOLIOS = {
  registro: "REG-2026-000456",
  solicitud: "SOL-2026-000123",
  reporte: "REP-2026-000045",
  lote: "LOTE-2026-0012",
} as const;

export const MOCK_ENTITY_USERS: Record<DemoRole, EntitySession> = {
  alcaldia: {
    email: "funcionario.pereira@demo.gov.co",
    userName: "Carlos Restrepo",
    role: "Operador",
    entityName: "Alcaldía de Pereira",
    kind: "entidad",
  },
  fundacion: {
    email: "ana@fundacionejemplo.org",
    userName: "Ana Gómez",
    role: "Operadora",
    entityName: "Fundación Ejemplo",
    onBehalfOf: "Encargada de Alcaldía de Pereira",
    agreement: { number: "045-2026", validUntil: "2027-03-31" },
    kind: "entidad",
  },
  control: {
    email: "control@demo.gov.co",
    userName: "Procuraduría Provincial",
    role: "Ente de control",
    entityName: "Procuraduría Provincial de Pereira",
    kind: "control",
  },
  admin: {
    email: "admin@demo.gov.co",
    userName: "Administración",
    role: "Administrador de la plataforma",
    entityName: "EmpatIA",
    kind: "admin",
  },
};

export const MOCK_ENTITY_HOME: EntityHome = {
  deliveries: 1240,
  amount: 890_000_000,
  inKindDeliveries: 12,
  activePrograms: 3,
  attention: [
    { kind: "solicitudes", count: 12, text: "solicitudes ciudadanas por revisar", tag: "Pendiente", tone: "pending", actionLabel: "Ver solicitudes" },
    { kind: "duplicados", count: 3, text: "alertas de duplicado sin resolver", tag: "Revisión necesaria", tone: "warning", actionLabel: "Ver alertas" },
    { kind: "disputas", count: 2, text: "disputas «No lo recibí»", tag: "Responder en 5 días", tone: "warning", actionLabel: "Ver disputas" },
    { kind: "convenio", text: "Tu convenio vence en 14 días", tag: "Próximo vencimiento", tone: "pending", actionLabel: "Ver convenio" },
  ],
};

/** Vista previa del lote demo_pereira_lote.csv (Flujo 8): 50 filas · 45 · 2 · 3. */
export function mockBatchPreview(fileName: string, headers?: string[]): BatchPreview {
  const fileHeaders = headers?.length
    ? headers
    : ["TIPO DOC", "CEDULA", "Nro documento", "APOYO", "VALOR", "FECHA", "MUNICIPIO", "COMUNA"];
  return {
    batchId: "lote-demo",
    fileName,
    totalRows: 50,
    columns: fileHeaders.map((header) => ({ header, suggested: guessField(header) })),
    ready: 45,
    errors: [
      { row: 8, doc: "CC ****7731", detail: "La fecha 31/02/2026 no existe" },
      { row: 33, doc: "CC ****0040", detail: "Municipio «Pereria» no está en DIVIPOLA" },
    ],
    duplicates: [
      { row: 17, doc: "CC ****0101", detail: "Ya recibió una transferencia en 2026" },
      { row: 29, doc: "CC ****4412", detail: "Aparece dos veces en este archivo" },
      { row: 44, doc: "CC ****9020", detail: "Ya recibió capital de trabajo en 2026" },
    ],
  };
}

function guessField(header: string): BatchPreview["columns"][number]["suggested"] {
  const h = header.toLowerCase();
  if (h.includes("tipo") && h.includes("doc")) return "tipo_documento";
  if (h.includes("cedula") || h.includes("cédula") || h.includes("documento")) return "numero_documento";
  if (h.includes("apoyo") || h.includes("tipo")) return "tipo_apoyo";
  if (h.includes("valor") || h.includes("monto")) return "valor";
  if (h.includes("fecha")) return "fecha_entrega";
  if (h.includes("municipio") || h.includes("ciudad")) return "municipio";
  if (h.includes("comuna") || h.includes("barrio")) return "comuna";
  if (h.includes("programa")) return "programa";
  return "ignorar";
}
