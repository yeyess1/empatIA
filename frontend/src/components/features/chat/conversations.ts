// Conversaciones de ejemplo (datos fijos) para la vista del chat.
// La lógica real del asistente se construye en otra rama; esta vista solo muestra cómo se ve.

export type ChatItem =
  | { kind: "bot"; text: string }
  | { kind: "user"; text: string }
  | { kind: "noted"; title: string; rows: [string, string][] }
  | { kind: "options"; options: string[] }
  | { kind: "folio"; label: string; folio: string };

export type ChatMode = "pedir" | "reportar";

export const CHAT_TITLES: Record<ChatMode, string> = {
  pedir: "Te ayudamos a pedir tu apoyo",
  reportar: "Cuéntanos qué pasó",
};

/** Flujo 2 (Jorge): registro y solicitud conversando. */
const REQUEST: ChatItem[] = [
  { kind: "bot", text: "¿Qué vendías y dónde?" },
  { kind: "user", text: "jugos en un carrito en el centro de Pereira" },
  {
    kind: "noted",
    title: "Anoté esto",
    rows: [["Ciudad", "Pereira"], ["Comuna", "Centro"], ["Negocio", "Informal · Jugos"], ["Modalidad", "Ambulante"]],
  },
  { kind: "bot", text: "¿Qué perdiste con el sismo? Puedes marcar varias." },
  { kind: "options", options: ["Puesto o local", "Mercancía", "Clientela", "Herramientas"] },
  { kind: "user", text: "Puesto o local, Mercancía" },
  { kind: "folio", label: "Quedaste registrado. Tu constancia:", folio: "REG-2026-000456" },
  { kind: "bot", text: "¿Qué apoyo necesitas?" },
  { kind: "options", options: ["Transferencia", "Capital de trabajo", "Reposición de puesto"] },
  { kind: "user", text: "Capital de trabajo" },
  { kind: "bot", text: "Listo. Revisa el formulario y toca Enviar cuando estés de acuerdo." },
];

/** Flujo 5 (María): reporte de una entrega que no recibió. */
const REPORT: ChatItem[] = [
  { kind: "bot", text: "Cuéntanos qué pasó. No necesitas dar tu cédula." },
  { kind: "user", text: "un intermediario se quedó con la mitad" },
  { kind: "bot", text: "¿En qué barrio pasó y más o menos cuándo?" },
  { kind: "user", text: "En el centro, a finales de septiembre" },
  { kind: "bot", text: "¿Quieres que el reporte sea anónimo o con tus datos?" },
  { kind: "options", options: ["Anónimo", "Con mis datos"] },
  { kind: "user", text: "Anónimo" },
  {
    kind: "noted",
    title: "Resumen de tu reporte",
    rows: [["Tipo", "Intermediario que se queda con parte"], ["Dónde", "Pereira · Centro"], ["Cuándo", "Septiembre de 2026"], ["Reporte", "Anónimo"]],
  },
  { kind: "folio", label: "Recibimos tu reporte. Tu folio:", folio: "REP-2026-000045" },
];

export const CONVERSATIONS: Record<ChatMode, ChatItem[]> = { pedir: REQUEST, reportar: REPORT };
