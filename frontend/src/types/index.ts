// Tipos compartidos del frontend. Siguen el modelo de datos de docs/producto/02-solucion.md.
// Cuando el backend publique estos recursos en contracts/openapi.json, se alinean aquí.

export type DocType = "CC" | "CE" | "PPT" | "NIT";

export type City = "Pereira" | "Manizales" | "Cali";

/** Fecha simple en formato ISO (AAAA-MM-DD). */
export type IsoDate = string;

export type SupportType =
  | "transferencia"
  | "capital_trabajo"
  | "reposicion_puesto"
  | "auxilio_arriendo"
  | "mercado";

export type DeliveryState = "vigente" | "confirmada" | "en_disputa" | "cancelada";

export interface Delivery {
  folio: string; // ENT-2026-004512
  supportType: SupportType;
  amount: number; // pesos colombianos (0 si no tiene valor)
  /** Donación en especie sin valor estimado: se muestra «En especie», nunca «$ 0». */
  inKind?: boolean;
  entity: string;
  date: IsoDate;
  state: DeliveryState;
  /** Etiqueta que manda la API («Capital de trabajo»); si falta se usa SUPPORT_LABEL. */
  supportLabel?: string;
}

/** Estados internos de la solicitud (spec · Modelo de datos). */
export type RequestState =
  | "recibida"
  | "faltan_pruebas"
  | "en_revision"
  | "informacion_pendiente"
  | "aprobada"
  | "rechazada"
  | "cancelada"
  | "entregada";

/** Lo que ve la persona: tres estados en lenguaje claro. */
export type PublicStatus = "recibido" | "en_proceso" | "no_entregado";

export interface TimelineStep {
  label: string;
  date?: IsoDate;
  done: boolean;
}

export interface SupportRequest {
  folio: string; // SOL-2026-000123
  supportType: SupportType;
  state: RequestState;
  createdAt: string; // ISO con hora
  reviewingEntity: string;
  timeline: TimelineStep[];
  reason?: string; // motivo si no se entregará
  supportLabel?: string; // etiqueta de la API, más fiel que SUPPORT_LABEL
  updatedAt?: string; // última decisión o cambio de estado (ISO con hora)
  desiredBenefit?: string; // lo que la persona escribió en «Beneficio deseado»
}

export type ReportStage = "recibido" | "en_revision" | "remitido" | "cerrado";

export interface Report {
  folio: string; // REP-2026-000045
  kind: string;
  stage: ReportStage;
  createdAt: IsoDate;
  sentTo?: string;
}

export type Modality = "ambulante" | "estacionario" | "semiestacionario";
export type Trade = "jugos" | "frutas" | "comidas" | "minutos" | "ropa" | "otro";
export type Loss = "puesto" | "mercancia" | "clientela" | "herramientas" | "desplazado" | "ventas";

export interface Business {
  folio: string; // REG-2026-000456
  name: string;
  formal: boolean;
  trade?: Trade;
  modality?: Modality;
  nit?: string;
  city: City;
  comuna: string;
  losses: Loss[];
}

/** Lo que devuelve la consulta ciudadana. Nunca trae el número completo del documento. */
export interface CitizenSpace {
  docType: DocType;
  last4: string;
  firstName?: string;
  city?: City;
  deliveries: Delivery[];
  requests: SupportRequest[];
  reports: Report[];
  businesses: Business[];
}

export interface CitizenSession {
  token: string;
  docType: DocType;
  last4: string;
  expiresAt: number; // epoch ms (la sesión dura 15 min)
}

export interface IdentityInput {
  docType: DocType;
  number: string;
  issueDate: IsoDate;
}

export type Origin = "chat" | "formulario";

export type LossRange = "menos_1m" | "1m_3m" | "3m_10m" | "mas_10m";

/** Registro del comerciante (Vista 1.5): persona + unidad productiva. */
export interface RegistrationInput {
  identity: IdentityInput;
  fullName: string;
  phone: string;
  formal: boolean;
  businessName: string;
  trade?: Trade;
  modality?: Modality;
  nit?: string;
  registryNumber?: string;
  address?: string;
  city: City;
  comuna: string;
  losses: Loss[];
  estimatedLoss: LossRange;
  origin: Origin;
}

/** Solicitud de apoyo (Vista 1.3), creada solo desde el botón Enviar. */
export interface RequestInput {
  token: string;
  businessFolio: string;
  losses: Loss[];
  supportType: SupportType;
  /** Beneficio deseado (opcional): se guarda en request.form_fields.desired_benefit. */
  desiredBenefit?: string;
  story: string;
  phone: string;
  consent: true;
  origin: Origin;
  /** Conversación del chat de la que nace la solicitud (la entidad ve su traza en la ficha). */
  chatConversationId?: string;
}

export type ReportKind =
  | "no_recibido"
  | "recibio_menos"
  | "cobro"
  | "intermediario"
  | "no_afectados"
  | "politico"
  | "discriminacion"
  | "otro";

export interface ReportInput {
  kind: ReportKind;
  story: string;
  anonymous: boolean;
  city?: City;
  /** Comuna (opcional), por nombre del catálogo. */
  comuna?: string;
  /** Barrio o sector, escrito por la persona (opcional). */
  neighborhood?: string;
  /** Fecha aproximada (AAAA-MM-DD). */
  approxDate?: IsoDate;
  /** Entidad y programa señalados (opcionales). */
  entityId?: string;
  programId?: string;
  deliveryFolio?: string;
  token?: string;
  origin?: Origin;
}

export interface ReportEntityOption {
  id: string;
  name: string;
}

export interface ReportProgramOption {
  id: string;
  name: string;
  entityId: string;
}

export interface ReportTargets {
  entities: ReportEntityOption[];
  programs: ReportProgramOption[];
}

/** Complemento de un reporte ya creado (p. ej. tras «No lo recibí»). Solo su dueño. */
export interface ReportDetailsInput {
  token: string;
  reportFolio: string;
  story?: string;
  neighborhood?: string;
  approxDate?: IsoDate;
}

/** Folio emitido con su constancia (solicitud, registro, reporte o lote). */
export interface Certificate {
  kind: "solicitud" | "registro" | "reporte" | "lote";
  folio: string;
  issuedAt: string;
  docType?: DocType;
  last4?: string;
  title: string; // «Capital de trabajo», «Jugos en carrito»…
  entity?: string;
}
