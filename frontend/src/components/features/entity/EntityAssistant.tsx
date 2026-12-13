"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { MessagesSquare, SendHorizontal, X } from "lucide-react";
import { FAB_CLASSES } from "@/components/layout/ChatFab";
import { canAct, caseFromPath, FAQ, parseIntent, SHORTCUTS, type AssistantIntent } from "@/lib/entity-assistant";
import type { EntitySession } from "@/types/entity";
import { AssistantCard, type CardSpec } from "./AssistantCards";

// Asistente de la entidad: responde preguntas y abre tarjetas de acción dentro del chat.
// El asistente prepara; la persona decide con «Confirmar». Las intenciones salen de palabras clave
// (lib/entity-assistant.ts), así que funciona sin modelo de lenguaje y sin conexión a uno.

type Message = { id: number; from: "bot" | "user"; text?: string; card?: CardSpec };

const GREETING =
  "Hola. Soy el asistente de EmpatIA para entidades. Puedo mostrarte tus pendientes y dejarte listas las acciones aquí mismo: aprobar, pedir información, rechazar, marcar entregada, resolver duplicados, responder disputas o cargar un archivo. Tú confirmas cada una.";

const FALLBACK =
  "No entendí. Prueba con «¿Qué tengo pendiente?», «revisa la SOL-2026-000098», «muéstrame los duplicados», «responder disputas» o «cargar archivo».";

const ASK_CASE: Record<string, string> = {
  approve: "¿Cuál solicitud? Escribe el folio (por ejemplo, SOL-2026-000098) o elige una de la lista.",
  reject: "¿Cuál solicitud? Escribe el folio o elige una de la lista.",
  request_info: "¿A cuál solicitud le pido información? Escribe el folio o elige una de la lista.",
  deliver: "¿Cuál solicitud aprobada marcas como entregada? Escribe el folio o elige una de la lista.",
  cancel: "Estas son las alertas de duplicado sin resolver. Elige la que quieres cancelar.",
  answer: "Estas son las disputas por responder. Elige una.",
};

/** Respuesta del asistente: texto, tarjeta o ambos. Nunca ejecuta: solo abre tarjetas. */
function reply(intent: AssistantIntent, session: EntitySession): Omit<Message, "id" | "from"> {
  const acts = canAct(session.kind);
  const noRole = `Tu cuenta es de ${session.role}. Puedo explicarte cómo funciona, pero revisar y decidir casos es del equipo operador de la entidad.`;
  switch (intent.kind) {
    case "ayuda":
      return { text: intent.answer };
    case "privado":
      return {
        text:
          intent.topic === "entidad"
            ? "Eso no lo puedo decir: por privacidad nunca muestro qué entidad hizo una entrega anterior ni por cuánto. Sí puedo mostrarte la alerta y dejarte lista la decisión."
            : "Eso no lo puedo decir: quién hace un reporte y lo que escribió solo lo ve el equipo de EmpatIA, que lo está revisando.",
      };
    case "pendientes":
      return acts ? { text: "Esto es lo que tienes pendiente:", card: { type: "pendientes" } } : { text: noRole };
    case "lista":
      return acts ? { card: { type: "lista", list: intent.list } } : { text: noRole };
    case "carga":
      return acts ? { card: { type: "carga" } } : { text: noRole };
    case "registro":
      return acts ? { text: "El registro tiene 6 pasos y tú guardas al final:", card: { type: "registro" } } : { text: noRole };
    case "caso": {
      if (!acts) return { text: noRole };
      const text = intent.decision
        ? "Te dejo la acción lista. Revisa los datos y toca «Confirmar» si estás de acuerdo; no se guarda nada hasta entonces."
        : "Aquí está el caso. La decisión es tuya.";
      return { text, card: { type: "caso", ref: intent.ref, decision: intent.decision } };
    }
    case "sin_caso": {
      if (!acts) return { text: noRole };
      const list = intent.decision === "cancel" ? "duplicados" : intent.decision === "answer" ? "disputas" : "solicitudes";
      return { text: ASK_CASE[intent.decision], card: { type: "lista", list } };
    }
    default:
      return { text: FALLBACK };
  }
}

/** Botón flotante y panel del asistente de la entidad (abajo a la derecha). */
export function EntityAssistant({ session }: { session: EntitySession }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([{ id: 0, from: "bot", text: GREETING }]);
  const [text, setText] = useState("");
  const nextId = useRef(1);
  const listRef = useRef<HTMLOListElement>(null);

  useEffect(() => {
    listRef.current?.lastElementChild?.scrollIntoView({ block: "nearest" });
  }, [messages.length, open]);

  const push = (userText: string, answer: Omit<Message, "id" | "from">) => {
    const id = nextId.current;
    nextId.current += 2;
    setMessages((m) => [...m, { id, from: "user", text: userText }, { id: id + 1, from: "bot", ...answer }]);
  };

  const ask = (question: string) => push(question, reply(parseIntent(question, caseFromPath(pathname)), session));
  const openCard = (spec: CardSpec, userText: string) => push(userText, { card: spec });

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className={FAB_CLASSES} aria-label="Abrir el asistente de la entidad (Chat)">
        <MessagesSquare aria-hidden className="size-6" />
        <span>Chat</span>
      </button>
    );
  }

  const chips = canAct(session.kind) ? SHORTCUTS : FAQ.map((f) => f.q);

  return (
    <section
      aria-labelledby="asistente-titulo"
      className="fixed right-4 bottom-4 z-40 flex max-h-[min(44rem,calc(100dvh-2rem))] w-[min(30rem,calc(100vw-2rem))] flex-col rounded-2xl border border-border bg-surface shadow-[0_10px_40px_rgb(24_26_31/0.25)] sm:right-6 sm:bottom-6"
    >
      <header className="flex items-center justify-between gap-2 border-b border-border px-4 py-2">
        <div>
          <h2 id="asistente-titulo" className="font-semibold">Asistente de la entidad</h2>
          <p className="text-xs text-muted">Prepara las acciones · tú confirmas</p>
        </div>
        <button type="button" onClick={() => setOpen(false)} className="inline-flex min-h-touch items-center gap-1 px-2 font-semibold text-primary">
          <X aria-hidden className="size-5" /> Cerrar
        </button>
      </header>
      <ol ref={listRef} className="flex flex-1 flex-col gap-2 overflow-y-auto bg-background p-4" aria-live="polite" aria-label="Conversación">
        {messages.map((m) =>
          m.from === "user" ? (
            <li key={m.id} className="max-w-[90%] self-end rounded-xl rounded-tr-sm bg-primary px-3 py-2 text-white">
              <span className="sr-only">Tú: </span>
              {m.text}
            </li>
          ) : (
            <li key={m.id} className="flex w-full flex-col gap-2 self-start">
              {m.text && <p className="max-w-[90%] rounded-xl rounded-tl-sm border border-border bg-surface px-3 py-2">{m.text}</p>}
              {m.card && <AssistantCard spec={m.card} onOpen={openCard} />}
            </li>
          ),
        )}
      </ol>
      <ul className="flex flex-wrap gap-2 border-t border-divider px-4 py-2" aria-label="Atajos">
        {chips.map((q) => (
          <li key={q}>
            <button type="button" onClick={() => ask(q)} className="min-h-10 rounded-xl border-2 border-primary px-3 text-left text-sm font-semibold text-primary">
              {q}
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
        <input id="asistente-texto" value={text} onChange={(e) => setText(e.target.value)} maxLength={500} autoComplete="off" placeholder="Ej.: aprueba la SOL-2026-000098" className="min-h-touch min-w-0 flex-1 rounded-lg border border-field bg-surface px-3" />
        <button type="submit" disabled={!text.trim()} aria-label="Enviar pregunta" className="flex min-h-touch min-w-touch items-center justify-center rounded-lg bg-primary text-white disabled:opacity-60">
          <SendHorizontal aria-hidden className="size-5" />
        </button>
      </form>
    </section>
  );
}
