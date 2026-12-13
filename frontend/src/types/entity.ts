// Tipos de la vista de la entidad (Módulo 2).

export type DemoRole = "alcaldia" | "fundacion" | "control" | "admin";

export interface EntitySession {
  email: string;
  userName: string;
  role: string; // «Operadora», «Operador»…
  entityName: string;
  onBehalfOf?: string; // «Encargada de Alcaldía de Pereira»
  agreement?: { number: string; validUntil: string };
  kind: "entidad" | "control" | "admin";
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

export interface EntityHome {
  deliveries: number;
  amount: number;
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
