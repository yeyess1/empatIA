// Intenciones del asistente de la entidad, por palabras clave (funciona sin modelo de lenguaje).
// Regla: el asistente PREPARA. Ninguna intención ejecuta nada: a lo sumo abre una tarjeta en el chat
// con la acción preseleccionada, y la persona la confirma con un botón.

import type { AttentionKind, ReviewDecision } from "@/types/entity";

export type CaseRef =
  | { type: "solicitud"; folio: string }
  | { type: "disputa"; id: string }
  | { type: "alerta"; id: string };

export type ListKind = Extract<AttentionKind, "solicitudes" | "duplicados" | "disputas">;

export type AssistantIntent =
  | { kind: "pendientes" }
  | { kind: "lista"; list: ListKind }
  | { kind: "caso"; ref: CaseRef; decision?: ReviewDecision | "deliver" | "cancel" }
  | { kind: "sin_caso"; decision: ReviewDecision | "deliver" | "cancel" | "answer" }
  | { kind: "carga" }
  | { kind: "registro" }
  | { kind: "privado"; topic: "entidad" | "reporte" }
  | { kind: "ayuda"; answer: string }
  | { kind: "desconocido" };

/** Preguntas frecuentes (respuesta fija) y atajos que se muestran como botones. */
export const FAQ: { q: string; a: string }[] = [
  { q: "¿Cómo reviso una solicitud?", a: "Pídeme «revisa la SOL-2026-000098» o abre «Solicitudes por revisar». Te muestro la ficha aquí, marcas la lista de verificación y eliges Aprobar, Pedir más información o Rechazar. Nada se guarda hasta que tocas «Confirmar»." },
  { q: "¿Qué hago con un duplicado?", a: "Pídeme «muéstrame los duplicados». Si la entrega nueva es un error, la cancelas desde aquí: no se registra y cuenta como duplicado evitado. Por privacidad no muestro quién hizo la entrega anterior." },
  { q: "¿Cuánto tiempo tengo para una disputa?", a: "Tienes 5 días hábiles para responder un «No lo recibí». Si se vence, el caso aparece primero ante el ente de control. Pídeme «responder disputas» y la contestas desde aquí." },
  { q: "¿Cómo cargo muchas entregas?", a: "Pídeme «cargar archivo»: eliges el CSV (o el de ejemplo), te muestro filas listas, errores y posibles duplicados, y confirmas la carga con un botón." },
];

export const SHORTCUTS: string[] = ["¿Qué tengo pendiente?", "Solicitudes por revisar", "Alertas de duplicado", "Disputas por responder", "Registrar una entrega", "Cargar archivo"];

const YEAR = "2026";

/** Quita tildes y pasa a minúsculas para comparar palabras clave. */
function plain(text: string): string {
  return text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/** Folio o id escrito en el mensaje: «SOL-2026-000098», «solicitud 98», «DIS-2026-000012», «ALE-2026-000031». */
export function findCaseRef(text: string): CaseRef | null {
  const upper = text.toUpperCase();
  const full = upper.match(/\b(SOL|DIS|ALE)-(\d{4})-(\d{1,6})\b/);
  if (full) {
    const id = `${full[1]}-${full[2]}-${full[3].padStart(6, "0")}`;
    return full[1] === "SOL" ? { type: "solicitud", folio: id } : full[1] === "DIS" ? { type: "disputa", id } : { type: "alerta", id };
  }
  const p = plain(text);
  const short = p.match(/\b(solicitud|disputa|alerta)\s+(?:n(?:o|umero|ro)?\.?\s*)?(\d{1,6})\b/);
  if (short) {
    const n = short[2].padStart(6, "0");
    if (short[1] === "solicitud") return { type: "solicitud", folio: `SOL-${YEAR}-${n}` };
    if (short[1] === "disputa") return { type: "disputa", id: `DIS-${YEAR}-${n}` };
    return { type: "alerta", id: `ALE-${YEAR}-${n}` };
  }
  return null;
}

/** Caso abierto en la pantalla actual (para «apruébala», «cancélala», «resume este caso»). */
export function caseFromPath(pathname: string | null): CaseRef | null {
  const m = pathname?.match(/^\/entidades\/(solicitudes|disputas|alertas)\/([^/]+)$/);
  if (!m) return null;
  const id = decodeURIComponent(m[2]);
  return m[1] === "solicitudes" ? { type: "solicitud", folio: id } : m[1] === "disputas" ? { type: "disputa", id } : { type: "alerta", id };
}

function decisionOf(p: string): ReviewDecision | "deliver" | "cancel" | "answer" | undefined {
  if (/\b(marca\w*|registra\w*)\b.*\bentregad|\bentregar\w*\b|\bya se entrego\b/.test(p)) return "deliver";
  if (/\b(pide|pedir|pidele|solicita\w*)\b.*\b(info\w*|datos|documento\w*|soporte\w*)\b|\bmas informacion\b/.test(p)) return "request_info";
  if (/\brechaz\w*\b|\bniega\w*\b|\bnegar\w*\b/.test(p)) return "reject";
  if (/\baprob\w*\b|\baprueb\w*\b/.test(p)) return "approve";
  if (/\bcancel\w*\b|\bno registr\w*\b|\bdescart\w*\b/.test(p)) return "cancel";
  if (/\bresponde\w*\b|\bcontesta\w*\b/.test(p)) return "answer";
  return undefined;
}

/** Clasifica el mensaje. `current` es el caso abierto en la pantalla, si hay uno. */
export function parseIntent(text: string, current: CaseRef | null = null): AssistantIntent {
  const p = plain(text).trim();
  if (!p) return { kind: "desconocido" };

  // Nunca: qué otra entidad entregó ni quién hizo un reporte.
  if (/\b(que|cual|cuales)\s+(otra\s+)?entidad\w*\b|\bquien\b.*\b(le\s+)?(dio|entrego|pago|giro)\b|\bentidad anterior\b/.test(p)) {
    return { kind: "privado", topic: "entidad" };
  }
  if (/\bquien\b.*\b(reporte|reporto|denuncio|denuncia|queja|hizo el reporte|puso)\b/.test(p)) return { kind: "privado", topic: "reporte" };

  const faq = FAQ.find((f) => plain(f.q) === p || plain(f.q).replace(/[¿?]/g, "") === p.replace(/[¿?]/g, ""));
  if (faq) return { kind: "ayuda", answer: faq.a };

  const decision = decisionOf(p);
  const ref = findCaseRef(text);
  if (ref) {
    const d = decision === "answer" ? undefined : decision;
    return { kind: "caso", ref, decision: d };
  }

  // Vista 2.6: «registrar una entrega», «nueva entrega» (no «marcar entregada», que es sobre una solicitud).
  if (/\b(registr\w*|nueva|crear|anotar)\b.*\bentregas?\b/.test(p) && !/\bentregad/.test(p)) return { kind: "registro" };
  if (/\b(carga\w*|subir|sube|archivo|csv|excel|lote|masiv\w*)\b/.test(p)) return { kind: "carga" };
  if (/\bpendiente\w*\b|\bque tengo\b|\bpor hacer\b|\bresumen\b|\batencion\b/.test(p) && !/\bsolicitud/.test(p)) return { kind: "pendientes" };
  if (/\bduplicad\w*\b|\balerta\w*\b/.test(p) && decision !== "cancel") return { kind: "lista", list: "duplicados" };
  if (/\bdisputa\w*\b|\bno lo recibi\b/.test(p) && !current) return { kind: "lista", list: "disputas" };
  if (/\bsolicitud\w*\b|\bbandeja\b|\bpor revisar\b/.test(p) && !decision) return { kind: "lista", list: "solicitudes" };

  if (decision) {
    if (current) return { kind: "caso", ref: current, decision: decision === "answer" ? undefined : decision };
    return { kind: "sin_caso", decision };
  }
  if (current && /\b(resum\w*|este caso|esta solicitud|esta ficha|este|esta|abre\w*|muestra\w*|revis\w*)\b/.test(p)) {
    return { kind: "caso", ref: current };
  }
  if (/\bdisputa\w*\b/.test(p)) return { kind: "lista", list: "disputas" };

  if (/\botro (tipo de )?apoyo\b|\bapoyo (distinto|diferente)\b|\bno (esta|aparece) en la lista\b|\bcapital de trabajo\b|\balivio tributario\b/.test(p)) {
    return { kind: "ayuda", answer: "En «Registrar una entrega», paso Apoyo, elige «Otro» al final de la lista: escribe qué entregaste (máx. 80 caracteres), descríbelo, pon el valor y, si quieres, la unidad o cantidad. Para los duplicados, «Otro» solo se compara con otras entregas «Otro» de la misma persona." };
  }
  if (/\barriendo\b|\bcampos\b/.test(p)) {
    return { kind: "ayuda", answer: "Un auxilio de arriendo pide el valor mensual, los meses cubiertos y el comprobante de pago. Lo revisas en la ficha de la solicitud." };
  }
  if (/\bplazo\b|\bcuanto tiempo\b|\bdias\b/.test(p)) return { kind: "ayuda", answer: FAQ[2].a };
  return { kind: "desconocido" };
}

/** Qué acciones permite cada tipo de cuenta. Solo los operadores de una entidad deciden casos. */
export function canAct(kind: "entidad" | "control" | "admin"): boolean {
  return kind === "entidad";
}
