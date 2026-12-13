// Modos del chat asistido. La conversación la arma el grafo del servidor (POST /api/v1/chat).

export type ChatMode = "pedir" | "reportar";

export const CHAT_TITLES: Record<ChatMode, string> = {
  pedir: "Te ayudamos a pedir tu apoyo",
  reportar: "Cuéntanos qué pasó",
};
