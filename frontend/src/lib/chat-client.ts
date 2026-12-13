// Cliente del chat asistido (POST /api/v1/chat). El servidor arma la conversación con un grafo
// y devuelve eventos para pintar. Nunca se le mandan cédula, fecha de expedición ni celular:
// esos datos van directo a /consulta, /registro y /solicitudes desde las tarjetas del chat.

import { apiFetch } from "@/lib/api/client";
import type { City, Loss, LossRange, Modality, ReportKind, SupportType, Trade } from "@/types";

export interface ChatOption {
  valor: unknown;
  etiqueta: string;
  ayuda?: string;
}

export interface RegistrationData {
  trade?: Trade;
  modality?: Modality;
  city?: City;
  comuna?: string;
  losses: Loss[];
  estimatedLoss?: LossRange;
}

export interface RequestSummaryData {
  businessFolio?: string;
  businessLabel?: string;
  losses: Loss[];
  supportType?: SupportType;
  story: string;
  /** Lo agrega el frontend al recibir el turno: conversación de origen (traza del agente). */
  chatConversationId?: string;
}

export interface ReportSummaryData {
  kind: ReportKind;
  city?: City | null;
  neighborhood?: string | null;
  approxDate?: string | null;
  story: string;
  anonymous: boolean;
  deliveryFolio?: string | null;
  reportFolio?: string | null;
  urgente: boolean;
}

export type ChatEvent =
  | { tipo: "bot"; texto: string; ayuda?: string }
  | { tipo: "opciones"; campo: string; multiple: boolean; opciones: ChatOption[]; seleccionadas?: unknown[] }
  | { tipo: "anote"; titulo: string; filas: [string, string][]; campos: Record<string, unknown> }
  | { tipo: "progreso"; paso: number; total: number }
  | { tipo: "identificacion" }
  | { tipo: "registro"; datos: RegistrationData }
  | { tipo: "resumen_solicitud"; datos: RequestSummaryData }
  | { tipo: "resumen_reporte"; datos: ReportSummaryData }
  | { tipo: "emergencia"; lineas: { nombre: string; numero: string }[] }
  /** «¿Por qué respondí esto?»: lo agrega el frontend con la explicación del turno (no viene en eventos). */
  | { tipo: "porque"; texto: string; fuente: ExplanationSource };

export type ExplanationSource = "ia" | "reglas" | "seguridad" | "sistema";

export interface ChatContext {
  identificado: boolean;
  negocios: { folio: string; label?: string; ciudad?: string; comuna?: string }[];
  entrega_folio?: string | null;
  reporte_folio?: string | null;
}

export type ChatInput = { texto: string } | { boton: { accion?: string; valor?: unknown } } | null;

export interface ChatTurn {
  eventos: ChatEvent[];
  estado: string;
  esperando: string | null;
  traza: string[];
  /** Id de la conversación: enlaza la solicitud con su traza (explicabilidad). */
  conversacion_id?: string;
  /** Explicación del turno en lenguaje claro: qué entendió el agente y quién lo decidió. */
  explicacion?: { texto: string; fuente: ExplanationSource } | null;
}

export function sendChatTurn(args: {
  modo: "pedir" | "reportar";
  estado: string | null;
  entrada: ChatInput;
  contexto?: ChatContext;
}): Promise<ChatTurn> {
  const body: Record<string, unknown> = { modo: args.modo, estado: args.estado };
  if (args.entrada && "texto" in args.entrada) body.texto = args.entrada.texto;
  if (args.entrada && "boton" in args.entrada) body.boton = args.entrada.boton;
  if (args.contexto) body.contexto = args.contexto;
  return apiFetch<ChatTurn>("/chat", { method: "POST", body });
}
