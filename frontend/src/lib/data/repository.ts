// Contrato que usan las vistas. Hay dos implementaciones: mock (demo) y api (FastAPI).
// Las vistas solo conocen esta interfaz; cambiar de fuente es cambiar NEXT_PUBLIC_DATA_SOURCE.

import type {
  Certificate,
  CitizenSession,
  CitizenSpace,
  IdentityInput,
  RegistrationInput,
  ReportInput,
  ReportTargets,
  RequestInput,
} from "@/types";
import type {
  BatchPreview,
  BatchResult,
  DemoRole,
  DuplicateDecision,
  EntityHome,
  EntitySession,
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
  getReportTargets(city?: string): Promise<ReportTargets>;
  createReport(input: ReportInput): Promise<Certificate>;
  getCertificate(folio: string): Promise<Certificate | null>;

  // Entidad (Módulo 2)
  entityLogin(email: string, password: string): Promise<EntitySession | null>;
  entityDemoLogin(role: DemoRole): Promise<EntitySession>;
  getEntityHome(): Promise<EntityHome>;
  /** `file` es el archivo real (la API lo recibe multipart); sin él se usa el archivo de ejemplo. */
  previewBatch(file: { name: string; headers?: string[]; file?: File }): Promise<BatchPreview>;
  confirmBatch(batchId: string, decisions: DuplicateDecision[]): Promise<BatchResult>;

  // Tablero público (Módulo 4 · Flujo 7)
  getDashboard(filters: DashboardFilters): Promise<Dashboard>;
  /** Polígonos de las comunas con sus cifras protegidas (mismos filtros). Se pide solo al abrir el mapa. */
  getDashboardMap(filters: DashboardFilters): Promise<ComunaMap>;
}
