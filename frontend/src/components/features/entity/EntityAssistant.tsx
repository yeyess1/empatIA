"use client";

import { useEffect, useRef, useState } from "react";
import { MessagesSquare, SendHorizontal, X } from "lucide-react";
import { FAB_CLASSES } from "@/components/layout/ChatFab";

// Asistente de la entidad con respuestas fijas (la lógica del chat se construye en otra rama).
const FAQ: { q: string; a: string }[] = [
  { q: "¿Cómo reviso una solicitud?", a: "En Inicio toca «Solicitudes por revisar» y abre un caso. En la ficha marcas la lista de verificación y eliges Aprobar, Pedir más información o Rechazar." },
  { q: "¿Qué hago con un duplicado?", a: "Abre la alerta desde «Alertas de duplicado». Si la entrega nueva es un error, cancélala: no se registra y cuenta como duplicado evitado." },
  { q: "¿Cuánto tiempo tengo para una disputa?", a: "Tienes 5 días hábiles para responder un «No lo recibí». Si se vence, el caso aparece primero ante el ente de control." },
  { q: "¿Cómo cargo muchas entregas?", a: "Usa «Cargar archivo» con la plantilla CSV. Revisas las columnas, los errores y los posibles duplicados antes de confirmar." },
];

type Message = { id: number; from: "bot" | "user"; text: string };

const FALLBACK = "Por ahora respondo las preguntas frecuentes de abajo. Pronto podré ayudarte con más cosas.";

/** Botón flotante y panel del asistente de la entidad (abajo a la derecha). */
export function EntityAssistant() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([{ id: 0, from: "bot", text: "Hola. Soy el asistente de EmpatIA para entidades. ¿En qué te ayudo?" }]);
  const [text, setText] = useState("");
  const nextId = useRef(1);
  const listRef = useRef<HTMLOListElement>(null);

  useEffect(() => {
    listRef.current?.lastElementChild?.scrollIntoView({ block: "nearest" });
  }, [messages.length, open]);

  const ask = (question: string) => {
    const match = FAQ.find((f) => f.q === question);
    const id = nextId.current;
    nextId.current += 2;
    setMessages((m) => [...m, { id, from: "user", text: question }, { id: id + 1, from: "bot", text: match?.a ?? FALLBACK }]);
  };

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className={FAB_CLASSES} aria-label="Abrir el asistente de la entidad (Chat)">
        <MessagesSquare aria-hidden className="size-6" />
        <span>Chat</span>
      </button>
    );
  }

  return (
    <section
      aria-labelledby="asistente-titulo"
      className="fixed right-4 bottom-4 z-40 flex max-h-[min(36rem,calc(100dvh-2rem))] w-[min(24rem,calc(100vw-2rem))] flex-col rounded-2xl border border-border bg-surface shadow-[0_10px_40px_rgb(24_26_31/0.25)] sm:right-6 sm:bottom-6"
    >
      <header className="flex items-center justify-between gap-2 border-b border-border px-4 py-2">
        <h2 id="asistente-titulo" className="font-semibold">Asistente de la entidad</h2>
        <button type="button" onClick={() => setOpen(false)} className="inline-flex min-h-touch items-center gap-1 px-2 font-semibold text-primary">
          <X aria-hidden className="size-5" /> Cerrar
        </button>
      </header>
      <ol ref={listRef} className="flex flex-1 flex-col gap-2 overflow-y-auto p-4" aria-live="polite" aria-label="Conversación">
        {messages.map((m) => (
          <li key={m.id} className={m.from === "bot" ? "max-w-[90%] self-start rounded-xl rounded-tl-sm border border-border bg-background px-3 py-2" : "max-w-[90%] self-end rounded-xl rounded-tr-sm bg-primary px-3 py-2 text-white"}>
            {m.from === "user" && <span className="sr-only">Tú: </span>}
            {m.text}
          </li>
        ))}
      </ol>
      <ul className="flex flex-wrap gap-2 border-t border-divider px-4 py-2" aria-label="Preguntas frecuentes">
        {FAQ.map((f) => (
          <li key={f.q}>
            <button type="button" onClick={() => ask(f.q)} className="min-h-touch rounded-xl border-2 border-primary px-3 text-left text-sm font-semibold text-primary">
              {f.q}
            </button>
          </li>
        ))}
      </ul>
      <form
        className="flex gap-2 border-t border-border p-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim()) ask(text.trim());
          setText("");
        }}
      >
        <label htmlFor="asistente-texto" className="sr-only">Escribe tu pregunta</label>
        <input id="asistente-texto" value={text} onChange={(e) => setText(e.target.value)} maxLength={500} autoComplete="off" placeholder="Escribe aquí…" className="min-h-touch min-w-0 flex-1 rounded-lg border border-field bg-surface px-3" />
        <button type="submit" disabled={!text.trim()} aria-label="Enviar pregunta" className="flex min-h-touch min-w-touch items-center justify-center rounded-lg bg-primary text-white disabled:opacity-60">
          <SendHorizontal aria-hidden className="size-5" />
        </button>
      </form>
    </section>
  );
}
