"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowLeft, NotebookPen, SendHorizontal } from "lucide-react";
import { useStoredValue } from "@/hooks/useStoredValue";
import { STORAGE_KEYS } from "@/lib/session";
import { ChatMessages } from "./ChatMessages";
import { CHAT_TITLES, CONVERSATIONS, type ChatMode } from "./conversations";
import { DeafQuestion } from "./DeafQuestion";

/** Vista del chat asistido con datos fijos. La lógica del asistente se integra en otra rama. */
export function ChatScreen({ mode }: { mode: ChatMode }) {
  // La respuesta del Paso 0 se recuerda durante la sesión para no repetir la pregunta.
  const remembered = useStoredValue<"si" | "no">(STORAGE_KEYS.deafAnswer);
  const [continued, setContinued] = useState(false);
  const showConversation = continued || remembered === "no";

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-4 sm:px-6">
      <header className="flex min-h-16 items-center justify-between gap-2 border-b border-border">
        <Link href="/" className="-ml-2 inline-flex min-h-touch items-center gap-2 px-2 font-semibold text-primary">
          <ArrowLeft aria-hidden className="size-5" />
          <span>Atrás</span>
        </Link>
        {mode === "pedir" && (
          <Link href="/solicitar" className="inline-flex min-h-touch items-center gap-2 px-2 font-semibold text-primary">
            <NotebookPen aria-hidden className="size-5" />
            <span>Ver formulario</span>
          </Link>
        )}
      </header>

      <main id="contenido" className="flex flex-1 flex-col pt-5 pb-4">
        <h1 className="font-serif text-2xl font-semibold">{CHAT_TITLES[mode]}</h1>
        <div className="mt-4 flex flex-1 flex-col gap-3">
          {remembered !== undefined && !showConversation && <DeafQuestion onContinue={() => setContinued(true)} />}
          {showConversation && <ChatMessages items={CONVERSATIONS[mode]} />}
        </div>
      </main>

      <form className="sticky bottom-0 flex gap-2 border-t border-border bg-background py-3" onSubmit={(e) => e.preventDefault()}>
        <label htmlFor="chat-texto" className="sr-only">Escribe tu mensaje</label>
        <input
          id="chat-texto"
          disabled
          placeholder="Escribe aquí…"
          title="Vista de ejemplo: el asistente se conecta pronto"
          className="min-h-touch flex-1 rounded-lg border border-field bg-surface px-3 text-base disabled:opacity-70"
        />
        <button type="submit" disabled aria-label="Enviar" className="flex min-h-touch min-w-touch items-center justify-center rounded-lg bg-primary text-white disabled:opacity-60">
          <SendHorizontal aria-hidden className="size-5" />
        </button>
      </form>
    </div>
  );
}
