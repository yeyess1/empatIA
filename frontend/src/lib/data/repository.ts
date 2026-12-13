// Contrato que usan las vistas. Hay dos implementaciones: mock (demo) y api (FastAPI).
// Las vistas solo conocen esta interfaz; cambiar de fuente es cambiar NEXT_PUBLIC_DATA_SOURCE.

import type { PresentialDepartment, PresentialPlan } from "@/types/presential";
import type {
  Certificate,
  CitizenSession,
  CitizenSpace,
  City,
  IdentityInput,
  RegistrationInput,
  ReportDetailsInput,
  ReportInput,
  ReportTargets,
  RequestInput,
  SupportType,
} from "@/types";
import type {
  AttentionCase,
  AttentionKind,
  BatchPreview,
  BatchResult,
  DeliverResult,
  DemoRole,
  DisputeAnswer,
  DisputeFile,
  DuplicateDecision,
  DuplicateFile,
  EntityAlerts,
  EntityHome,
  EntitySession,
  InboxFilter,
  InboxPage,
  KpiDetail,
  KpiKind,
  RequestFile,
  ReviewDecision,
} from "@/types/entity";
import type { ComunaMap, Dashboard, DashboardFilters } from "@/types/dashboard";

export interface ConsultResult {
  session: CitizenSession;
  space: CitizenSpace;
}

export interface Repository {
  // Comerciante (Módulo 1)
  /** null = «No encontramos apoyos registrados con esos datos» (mismo mensaje exista o no la cédula). */
  consult(input: IdentityInput): Promise<ConsultResult | null>;
  getSpace(token: string): Promise<CitizenSpace>;
  disputeDelivery(token: string, deliveryFolio: string): Promise<Certificate>;
  /** «Sí lo recibí»: la entrega pasa a confirmada (CU-C05). */
  confirmDelivery(token: string, deliveryFolio: string): Promise<void>;
  register(input: RegistrationInput): Promise<{ certificate: Certificate; session: CitizenSession }>;
  submitRequest(input: RequestInput): Promise<Certificate>;
  /** Tipos de apoyo con un programa abierto en la ciudad (y que cubre la comuna). null = no se puede saber: mostrar todos. */
  getOpenSupportTypes(city: City, comuna?: string): Promise<SupportType[] | null>;
  getReportTargets(city?: string): Promise<ReportTargets>;
  createReport(input: ReportInput): Promise<Certificate>;
  /** Completa un reporte propio (PATCH /reportes/{folio}); el relato se agrega al existente. */
  addReportDetails(input: ReportDetailsInput): Promise<Certificate>;
  getCertificate(folio: string): Promise<Certificate | null>;

  // Entidad (Módulo 2)
  entityLogin(email: string, password: string): Promise<EntitySession | null>;
  entityDemoLogin(role: DemoRole): Promise<EntitySession>;
  getEntityHome(): Promise<EntityHome>;
  /** Detalle desplegable de una cifra de Inicio. */
  getKpiDetail(kind: KpiKind): Promise<KpiDetail>;
  /** Lista corta de casos de una fila de «Necesitan tu atención». */
  getAttentionCases(kind: AttentionKind): Promise<AttentionCase[]>;
  /** Vista 2.5 · Bandeja de solicitudes, de la más antigua a la más reciente. */
  getInbox(filter: InboxFilter): Promise<InboxPage>;
  /** Vista 2.7 · Disputas «No lo recibí», alertas de duplicado y avisos de reportes. */
  getAlerts(): Promise<EntityAlerts>;
  getRequestFile(folio: string): Promise<RequestFile | null>;
  /** Devuelve el mensaje de confirmación de la API. */
  reviewRequest(folio: string, decision: ReviewDecision, checklist: Record<string, boolean>, reason?: string): Promise<string>;
  /** «Marcar como entregada» una solicitud aprobada (crea la entrega con el monto del programa). */
  markDelivered(folio: string): Promise<DeliverResult>;
  getDispute(id: string): Promise<DisputeFile | null>;
  answerDispute(id: string, answer: DisputeAnswer, response: string): Promise<string>;
  getDuplicateAlert(id: string): Promise<DuplicateFile | null>;
  /** «Cancelar»: no se registra la entrega y cuenta como duplicado evitado. */
  cancelDuplicate(id: string): Promise<string>;
  /** `file` es el archivo real (la API lo recibe multipart); sin él se usa el archivo de ejemplo. */
  previewBatch(file: { name: string; headers?: string[]; file?: File }): Promise<BatchPreview>;
  confirmBatch(batchId: string, decisions: DuplicateDecision[]): Promise<BatchResult>;

  // Tablero público (Módulo 4 · Flujo 7)
  getDashboard(filters: DashboardFilters): Promise<Dashboard>;
  /** Polígonos de las comunas con sus cifras protegidas (mismos filtros). Se pide solo al abrir el mapa. */
  getDashboardMap(filters: DashboardFilters): Promise<ComunaMap>;

  // Puntos de atención presencial sugeridos (modelo Weber sobre la encuesta TIC del MinTIC)
  getPresentialDepartments(): Promise<PresentialDepartment[]>;
  /** Ubica `points` puntos presenciales en el departamento minimizando la distancia ponderada. */
  optimizePresentialPoints(department: string, points: number): Promise<PresentialPlan>;
}
