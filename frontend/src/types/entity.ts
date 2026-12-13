// Tipos de la vista de la entidad (Módulo 2).

export type DemoRole = "alcaldia" | "fundacion" | "admin";

export interface EntitySession {
  email: string;
  userName: string;
  role: string; // «Operadora», «Operador»…
  entityName: string;
  onBehalfOf?: string; // «Encargada de Alcaldía de Pereira»
  agreement?: { number: string; validUntil: string };
  kind: "entidad" | "admin";
  /** Access token de Supabase Auth (solo con la API real). */
  token?: string;
}

export type AttentionKind = "solicitudes" | "duplicados" | "disputas" | "convenio" | "vencimiento";

export interface AttentionItem {
  kind: AttentionKind;
  count?: number;
  text: string;
  tag: string; // «Pendiente», «Revisión necesaria»…
  tone: "pending" | "warning";
  actionLabel: string;
}

/** Un caso pendiente en la lista desplegable de «Necesitan tu atención». */
export interface AttentionCase {
  id: string;
  folio: string; // SOL-…, ENT-… o ALE-…
  title: string; // «Capital de trabajo»
  doc: string; // enmascarado: CC ****0202
  detail: string; // «Cuba · hace 3 días»
  href: string; // ficha del caso
}

export type KpiKind = "entregas" | "monto" | "programas";

export interface KpiDetail {
  rows: { label: string; value: string }[];
  note?: string;
}

/** Ficha de una solicitud ciudadana (Vista 2.5). */
export interface RequestFile {
  folio: string;
  doc: string;
  statusLabel: string;
  supportLabel: string;
  programName?: string;
  suggestedAmount?: number;
  place: string; // «Pereira · Cuba»
  channelLabel: string;
  createdAt: string;
  daysWaiting: number;
  business: { label: string; value: string }[];
  checks: { label: string; ok: boolean | null }[];
  narrative?: string;
  /** «Beneficio deseado» que escribió la persona (opcional). */
  desiredBenefit?: string;
  checklist: { code: string; label: string }[];
  decided?: string; // etiqueta de la decisión si ya se decidió
  /** Traza del agente del chat, si la solicitud nació en el chat (explicabilidad). */
  chatTrace?: ChatTraceStep[];
}

/** Un turno del chat tal como quedó en la traza: texto redactado y decisiones del grafo. */
export interface ChatTraceStep {
  turn: number;
  node?: string;
  userText?: string;
  events: string[];
  model?: string;
  latencyMs?: number;
  createdAt: string;
}

export type ReviewDecision = "approve" | "reject" | "request_info";

/** Resultado de «Marcar como entregada»: la entrega quedó creada o salió una alerta de duplicado. */
export type DeliverResult =
  | { status: "delivered"; message: string }
  | { status: "duplicate"; message: string; alertId: string };

/** Disputa «No lo recibí» sobre una entrega de la entidad. */
export interface DisputeFile {
  id: string;
  deliveryFolio: string;
  doc: string;
  programName: string;
  supportLabel: string;
  amount?: number;
  deliveredAt: string;
  place: string;
  receiptCode?: string;
  citizenComment?: string;
  statusLabel: string;
  dueAt: string;
}

export type DisputeAnswer = "answered" | "corrected" | "acknowledged";

/** Alerta de posible duplicado pendiente de decisión. */
export interface DuplicateFile {
  id: string;
  doc: string;
  supportLabel: string;
  message: string;
  createdAt: string;
}

/** Filtro de la Bandeja de solicitudes (Vista 2.5). `all` = todas. */
export type InboxFilter = "received" | "in_review" | "approved" | "all";

/** Una fila de la Bandeja de solicitudes. */
export interface InboxRow {
  folio: string;
  doc: string; // enmascarado
  supportLabel: string;
  programName?: string;
  comuna: string;
  tradeLabel: string;
  channelLabel: string;
  status: string; // received, in_review, approved…
  statusLabel: string;
  daysWaiting: number;
}

export interface InboxPage {
  rows: InboxRow[];
  total: number;
}

/** Disputa en la lista de Alertas: con los días hábiles que quedan del plazo de 5. */
export interface DisputeAlert extends DisputeFile {
  businessDaysLeft: number;
  overdue: boolean;
}

/** Aviso sin texto: hay reportes en revisión sobre un programa de la entidad. */
export interface ReportNotice {
  programName?: string;
  count: number;
  message: string;
}

/** Vista 2.7 · Alertas de la entidad. */
export interface EntityAlerts {
  disputes: DisputeAlert[];
  duplicates: DuplicateFile[];
  reportNotices: ReportNotice[];
}

export interface EntityHome {
  deliveries: number;
  amount: number; // suma solo las entregas con valor
  inKindDeliveries?: number; // en especie: se cuentan aparte
  activePrograms: number;
  attention: AttentionItem[];
}

/** Campo destino de la carga masiva (plantilla oficial). */
export type BatchField =
  | "tipo_documento"
  | "numero_documento"
  | "tipo_apoyo"
  | "valor"
  | "fecha_entrega"
  | "municipio"
  | "zona"
  | "comuna"
  | "programa"
  | "ignorar";

export interface ColumnMatch {
  header: string; // como viene en el archivo: «CEDULA», «Nro documento»
  suggested: BatchField;
}

export interface BatchRowIssue {
  row: number;
  doc: string; // enmascarado
  detail: string;
}

export interface BatchPreview {
  batchId: string;
  fileName: string;
  totalRows: number;
  columns: ColumnMatch[];
  ready: number;
  errors: BatchRowIssue[];
  duplicates: BatchRowIssue[];
}

export type DuplicateDecision =
  | { row: number; action: "excluir" }
  | { row: number; action: "registrar"; justification: string };

export interface BatchResult {
  folio: string; // LOTE-2026-0012
  registered: number;
  excluded: number;
  issuedAt: string;
}
