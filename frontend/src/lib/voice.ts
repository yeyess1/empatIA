// Lectura en voz alta del chat con la voz que ya trae el teléfono (Web Speech API, speechSynthesis).
// Gratis, sin servidor y sin datos móviles extra. Si el navegador no la soporta, todo sigue igual.

import type { ChatEvent } from "@/lib/chat-client";

/** Preferencia «Leer en voz alta» de esta sesión: true/false; sin valor = aún no responde. Solo sessionStorage. */
export const READ_ALOUD_KEY = "empatia.voz";

// Preferencia de voces: español de Colombia, luego Latinoamérica, luego cualquier español.
const LANG_ORDER = ["es-co", "es-419", "es-us", "es-mx"];
// Chrome corta las frases largas (~15 s): se parte el texto en trozos cortos que se encolan.
const MAX_CHUNK = 180;

let cachedVoice: SpeechSynthesisVoice | null = null;
let listening = false;

export function speechSupported(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window && typeof window.SpeechSynthesisUtterance === "function";
}

function pickVoice(): SpeechSynthesisVoice | null {
  if (cachedVoice) return cachedVoice;
  const synth = window.speechSynthesis;
  if (!listening) {
    listening = true;
    // Las voces cargan tarde en Chrome; al llegar se vuelve a elegir.
    synth.addEventListener?.("voiceschanged", () => {
      cachedVoice = null;
    });
  }
  const voices = synth.getVoices();
  const lang = (v: SpeechSynthesisVoice) => v.lang.toLowerCase().replace("_", "-");
  for (const wanted of LANG_ORDER) {
    const match = voices.find((v) => lang(v) === wanted);
    if (match) return (cachedVoice = match);
  }
  return (cachedVoice = voices.find((v) => lang(v).startsWith("es")) ?? null);
}

function chunks(text: string): string[] {
  const sentences = text.replace(/\s+/g, " ").trim().match(/[^.!?¿¡:;]+[.!?:;]*\s*/g) ?? [];
  const out: string[] = [];
  let current = "";
  for (const sentence of sentences) {
    if (current && (current + sentence).length > MAX_CHUNK) {
      out.push(current.trim());
      current = "";
    }
    current += sentence;
  }
  if (current.trim()) out.push(current.trim());
  return out;
}

/** Lee el texto en voz alta. Por defecto corta lo que se estaba leyendo. Nunca lanza error. */
export function speak(text: string, { interrupt = true }: { interrupt?: boolean } = {}): void {
  if (!speechSupported() || !text.trim()) return;
  try {
    const synth = window.speechSynthesis;
    if (interrupt) synth.cancel();
    synth.resume(); // Chrome a veces queda en pausa tras cambiar de pestaña.
    const voice = pickVoice();
    for (const part of chunks(text)) {
      const utterance = new SpeechSynthesisUtterance(part);
      utterance.lang = voice?.lang ?? "es-CO";
      if (voice) utterance.voice = voice;
      utterance.rate = 0.95;
      synth.speak(utterance);
    }
  } catch {
    // Sin voz disponible: el chat sigue funcionando en texto.
  }
}

export function stopSpeaking(): void {
  if (!speechSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Nada que detener.
  }
}

/** Números de teléfono dígito a dígito («1 2 3», no «ciento veintitrés»). */
function digits(value: string): string {
  return value.replace(/\d/g, "$& ").trim();
}

function sentence(text: string): string {
  const t = text.trim();
  return /[.!?:]$/.test(t) ? t : `${t}.`;
}

/** Texto que se lee (y se anuncia al lector de pantalla) para cada evento del asistente. */
export function eventSpeech(event: ChatEvent): string {
  switch (event.tipo) {
    case "porque":
      return "";
    case "bot":
      return [event.texto, event.ayuda].filter(Boolean).map((t) => sentence(t!)).join(" ");
    case "progreso":
      return `Paso ${event.paso} de ${event.total}.`;
    case "anote":
      return [sentence(event.titulo), ...event.filas.map(([label, value]) => sentence(`${label}: ${value}`))].join(" ");
    case "opciones": {
      const list = event.opciones.map((o) => sentence(o.ayuda ? `${o.etiqueta}, ${o.ayuda}` : o.etiqueta)).join(" ");
      return event.multiple
        ? `Puedes marcar varias opciones y tocar Listo: ${list}`
        : `Opciones, toca la que corresponda: ${list}`;
    }
    case "emergencia":
      return `Si estás en peligro, llama ya. ${event.lineas.map((l) => `${l.nombre}: ${digits(l.numero)}.`).join(" ")}`;
    case "identificacion":
      return "Abajo hay un formulario para escribir tus datos. Al terminar, toca Continuar.";
    case "registro":
      return "Abajo hay un formulario para registrar tu negocio. Revísalo y toca Registrar mi negocio.";
    case "resumen_solicitud":
      return "Abajo está el resumen de tu solicitud. Revísalo y envíala.";
    case "resumen_reporte":
      return "Abajo está el resumen de tu reporte. Revísalo y confírmalo.";
  }
}
