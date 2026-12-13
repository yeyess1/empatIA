"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { BackButton } from "@/components/layout/BackButton";
import { Check, NotebookPen, Phone, RotateCcw, SendHorizontal } from "lucide-react";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { useCitizenSession } from "@/hooks/useCitizenSession";
import { useReadAloud } from "@/hooks/useReadAloud";
import { useStoredValue } from "@/hooks/useStoredValue";
import { ApiError } from "@/lib/api/client";
import { sendChatTurn, type ChatContext, type ChatEvent, type ChatInput, type ChatOption } from "@/lib/chat-client";
import { saveRequestDraft } from "@/lib/drafts";
import { saveSessionValue, STORAGE_KEYS } from "@/lib/session";
import { eventSpeech, speak, stopSpeaking } from "@/lib/voice";
import { businessLabel, IdentificationCard, RegistrationCard, ReportSummaryCard, RequestSummaryCard } from "./ChatCards";
import { CHAT_TITLES, type ChatMode } from "./conversations";
import { DeafQuestion } from "./DeafQuestion";
import { ReadAloudToggle, VoiceQuestion } from "./ReadAloud";

type NewItem = { from: "user"; text: string } | { from: "bot"; event: ChatEvent };
type Item = NewItem & { id: number };

const BOT = "max-w-[85%] self-start rounded-xl rounded-tl-sm border border-border bg-surface px-4 py-3";
const USER = "max-w-[85%] self-end rounded-xl rounded-tr-sm bg-primary px-4 py-3 text-white";
const INTERACTIVE = new Set(["opciones", "identificacion", "registro", "resumen_solicitud", "resumen_reporte"]);

/** Chat asistido conectado al grafo del servidor (Modo 1 pedir apoyo, Modo 2 reportar). */
export function ChatScreen({ mode }: { mode: ChatMode }) {
  // La respuesta del Paso 0 se recuerda durante la sesión para no repetir la pregunta.
  const remembered = useStoredValue<"si" | "no">(STORAGE_KEYS.deafAnswer);
  const [continued, setContinued] = useState(false);
  const showConversation = continued || remembered === "no";
  const { answered: voiceAnswered } = useReadAloud();
  const deafRef = useRef<HTMLDivElement>(null);

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-4 sm:px-6">
      <header className="flex min-h-16 items-center justify-between gap-2 border-b border-border">
        <BackButton />
        <Link href={mode === "pedir" ? "/solicitar" : "/reportar"} className="inline-flex min-h-touch items-center gap-2 px-2 font-semibold text-primary">
          <NotebookPen aria-hidden className="size-5" />
          <span>Ver formulario</span>
        </Link>
      </header>

      <main id="contenido" className="flex flex-1 flex-col pt-5">
        <h1 className="font-serif text-2xl font-semibold">{CHAT_TITLES[mode]}</h1>
        {(showConversation || voiceAnswered) && (
          <div className="mt-3">
            <ReadAloudToggle />
          </div>
        )}
        {remembered !== undefined && !showConversation && (
          <div className="mt-4 flex flex-col gap-4">
            {/* Paso 0: primero la lectura en voz alta (personas ciegas), luego la pregunta de personas sordas. */}
            <VoiceQuestion nextText={() => deafRef.current?.innerText ?? ""} />
            <div ref={deafRef}>
            <DeafQuestion onContinue={() => setContinued(true)} />
            </div>
          </div>
        )}
        {showConversation && <Conversation mode={mode} />}
      </main>
    </div>
  );
}

function Conversation({ mode }: { mode: ChatMode }) {
  const citizen = useCitizenSession();
  const token = citizen.status === "active" ? citizen.session.token : null;
  const deliveryFolio = useStoredValue<string>(STORAGE_KEYS.disputedDelivery);
  const reportFolio = useStoredValue<string>(STORAGE_KEYS.disputedReport);

  const [items, setItems] = useState<Item[]>([]);
  const [estado, setEstado] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState<{ input: ChatInput; echo?: string; message: string } | null>(null);
  const [text, setText] = useState("");
  const nextId = useRef(0);
  const started = useRef(false);
  const listRef = useRef<HTMLOListElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const { enabled: readAloud } = useReadAloud();
  // Lo nuevo del asistente se anuncia al lector de pantalla (TalkBack/VoiceOver) en esta región…
  const [announcement, setAnnouncement] = useState("");
  // …o, si el foco se perdió (el botón tocado quedó deshabilitado), el foco pasa al primer mensaje nuevo.
  const focusItem = useRef<number | null>(null);

  const push = useCallback((add: NewItem[]) => {
    setItems((prev) => [...prev, ...add.map((a) => ({ ...a, id: nextId.current++ }))]);
  }, []);

  const send = useCallback(
    async (input: ChatInput, echo?: string, contexto?: ChatContext) => {
      if (echo) push([{ from: "user", text: echo }]);
      setPending(true);
      setFailed(null);
      try {
        const turn = await sendChatTurn({ modo: mode, estado, entrada: input, contexto });
        setEstado(turn.estado);
        const firstNew = nextId.current;
        const withConversation = (event: ChatEvent): ChatEvent =>
          event.tipo === "resumen_solicitud" && turn.conversacion_id
            ? { ...event, datos: { ...event.datos, chatConversationId: turn.conversacion_id } }
            : event;
        const why: ChatEvent[] = turn.explicacion
          ? [{ tipo: "porque", texto: turn.explicacion.texto, fuente: turn.explicacion.fuente }]
          : [];
        push([...turn.eventos.map(withConversation), ...why].map((event) => ({ from: "bot" as const, event })));
        const spoken = turn.eventos.map(eventSpeech).join(" ");
        if (readAloud) speak(spoken);
        if (focusLost()) focusItem.current = firstNew;
        else setAnnouncement((prev) => (prev === spoken ? `${spoken}\u00a0` : spoken));
        const summary = turn.eventos.find((e) => e.tipo === "resumen_solicitud");
        if (summary?.tipo === "resumen_solicitud") {
          // «Ver formulario» abre el mismo borrador, con los campos marcados «desde el chat».
          const d = summary.datos;
          saveRequestDraft({
            step: 3,
            businessFolio: d.businessFolio,
            losses: d.losses,
            supportType: d.supportType,
            story: d.story,
            phone: "",
            fromChat: ["businessFolio", "losses", "supportType", ...(d.story ? ["story"] : [])],
          });
        }
      } catch (error) {
        const message =
          error instanceof ApiError && error.status === 400
            ? error.message
            : "No pudimos conectar con el asistente. Revisa tu señal e intenta de nuevo.";
        setFailed({ input, message });
        if (readAloud) speak(message);
      } finally {
        setPending(false);
      }
    },
    [estado, mode, push, readAloud],
  );

  // Primer turno: el contexto (sesión, negocios, entrega en disputa) viaja solo aquí.
  useEffect(() => {
    if (started.current || citizen.status === "loading" || deliveryFolio === undefined || reportFolio === undefined) return;
    started.current = true;
    void (async () => {
      let negocios: ChatContext["negocios"] = [];
      if (token && mode === "pedir") {
        try {
          const { repo } = await import("@/lib/data");
          const space = await repo.getSpace(token);
          negocios = space.businesses.map((b) => ({ folio: b.folio, label: businessLabel(b), ciudad: b.city, comuna: b.comuna }));
        } catch {
          // Sin el espacio, el chat pregunta si ya se registró.
        }
      }
      await send(null, undefined, {
        identificado: Boolean(token),
        negocios,
        entrega_folio: mode === "reportar" ? deliveryFolio : null,
        reporte_folio: mode === "reportar" && token ? reportFolio : null,
      });
    })();
  }, [citizen.status, deliveryFolio, mode, reportFolio, send, token]);

  // Cada mensaje nuevo (de la persona o del asistente) y el «Escribiendo…» llevan la vista al final.
  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const target = focusItem.current;
    focusItem.current = null;
    const item = target === null ? null : list.querySelector<HTMLElement>(`[data-item="${target}"]`);
    item?.focus({ preventScroll: true }); // el lector de pantalla lee la respuesta; el scroll lo hace el final
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    endRef.current?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "end" });
  }, [items.length, pending]);

  // Al salir del chat se calla la voz.
  useEffect(() => stopSpeaking, []);

  // Solo el último evento interactivo responde; los anteriores quedan como historial.
  const lastInteractive = [...items].reverse().find((i) => i.from === "bot" && INTERACTIVE.has(i.event.tipo))?.id;
  const lastItemId = items.at(-1)?.id;
  const answerable = (id: number) => !pending && id === lastInteractive && isTail(items, id, lastItemId);

  function submitText(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = text.trim();
    if (!value || pending) return;
    setText("");
    void send({ texto: value }, value);
  }

  function reportSent(folio: string) {
    saveSessionValue(STORAGE_KEYS.disputedDelivery, null);
    saveSessionValue(STORAGE_KEYS.disputedReport, null);
    void send({ boton: { accion: "reporte_enviado", valor: { folio } } }, "Confirmé el reporte");
  }

  return (
    <>
      <p className="sr-only" aria-live="polite" aria-atomic="true">
        {announcement}
      </p>
      <ol ref={listRef} className="mt-4 flex flex-1 flex-col gap-3 pb-4" aria-label="Conversación">
        {items.map((item) => (
          <li key={item.id} className={`${itemClass(item)} scroll-mt-4`} data-item={item.id} tabIndex={item.from === "bot" ? -1 : undefined}>
            {item.from === "user" ? (
              <p>
                <span className="sr-only">Tú: </span>
                {item.text}
              </p>
            ) : (
              <EventView
                event={item.event}
                active={answerable(item.id)}
                token={token}
                onOption={(valor, echo) => void send({ boton: { valor } }, echo)}
                onButton={(accion, valor, echo) => void send({ boton: { accion, valor } }, echo)}
                onReportSent={reportSent}
              />
            )}
          </li>
        ))}
        {pending && (
          <li className={`${BOT} text-muted`} role="status">
            Escribiendo…
          </li>
        )}
      </ol>
      <div ref={endRef} aria-hidden className="h-px scroll-mb-28" />

      {failed && (
        <div className="pb-3">
          <Notice
            tone="error"
            title={failed.message}
            action={
              estado === null || failed.message.startsWith("La conversación") ? (
                <Button variant="secondary" icon={<RotateCcw aria-hidden className="size-5" />} onClick={() => window.location.reload()}>
                  Empezar de nuevo
                </Button>
              ) : (
                <Button variant="secondary" icon={<RotateCcw aria-hidden className="size-5" />} onClick={() => void send(failed.input)}>
                  Intentar de nuevo
                </Button>
              )
            }
          />
        </div>
      )}

      <form className="sticky bottom-0 flex gap-2 border-t border-border bg-background py-3" onSubmit={submitText}>
        <label htmlFor="chat-texto" className="sr-only">Escribe tu mensaje</label>
        <input
          id="chat-texto"
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={2000}
          autoComplete="off"
          placeholder="Escribe aquí…"
          className="min-h-touch flex-1 rounded-lg border border-field bg-surface px-3 text-base"
        />
        <button
          type="submit"
          disabled={pending || !text.trim()}
          aria-label="Enviar mensaje"
          className="flex min-h-touch min-w-touch items-center justify-center rounded-lg bg-primary text-white disabled:opacity-60"
        >
          <SendHorizontal aria-hidden className="size-5" />
        </button>
      </form>
    </>
  );
}

/** El foco quedó en la nada: en el cuerpo o en un botón que se deshabilitó al enviar. */
function focusLost(): boolean {
  const active = document.activeElement as HTMLElement | null;
  return !active || active === document.body || (active as HTMLButtonElement).disabled === true;
}

/** Un evento interactivo sigue activo si después solo vinieron mensajes del asistente. */
function isTail(items: Item[], id: number, lastId: number | undefined): boolean {
  if (lastId === undefined) return false;
  const index = items.findIndex((i) => i.id === id);
  return items.slice(index + 1).every((i) => i.from === "bot" && !INTERACTIVE.has(i.event.tipo));
}

function itemClass(item: Item): string {
  if (item.from === "user") return USER;
  switch (item.event.tipo) {
    case "bot":
    case "anote":
      return BOT;
    case "progreso":
      return "self-start text-sm font-semibold text-muted";
    case "porque":
      return "max-w-[85%] self-start text-sm";
    default:
      return "w-full self-start";
  }
}

interface EventViewProps {
  event: ChatEvent;
  active: boolean;
  token: string | null;
  onOption: (valor: unknown, echo: string) => void;
  onButton: (accion: string, valor: unknown, echo: string) => void;
  onReportSent: (folio: string) => void;
}

function EventView({ event, active, token, onOption, onButton, onReportSent }: EventViewProps) {
  switch (event.tipo) {
    case "porque":
      return <WhyAnswer texto={event.texto} fuente={event.fuente} />;
    case "bot":
      return (
        <>
          <p>{event.texto}</p>
          {event.ayuda && <p className="mt-1 text-sm text-muted">{event.ayuda}</p>}
        </>
      );
    case "progreso":
      return <p>Paso {event.paso} de {event.total}</p>;
    case "anote":
      return (
        <>
          <p className="font-semibold">{event.titulo}</p>
          <dl className="mt-1">
            {event.filas.map(([label, value]) => (
              <div key={label} className="flex gap-2">
                <dt className="text-muted">{label}:</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </>
      );
    case "opciones":
      return <Options event={event} active={active} onPick={onOption} />;
    case "emergencia":
      return (
        <div className="rounded-xl border-2 border-danger bg-surface p-4" role="alert">
          <p className="font-semibold">Si estás en peligro, llama ya:</p>
          <ul className="mt-2 flex flex-col gap-2">
            {event.lineas.map((l) => (
              <li key={l.numero}>
                <a href={`tel:${l.numero}`} className="inline-flex min-h-touch items-center gap-2 font-semibold text-primary underline underline-offset-4">
                  <Phone aria-hidden className="size-5" />
                  <span>{l.nombre}: <span className="tabular">{l.numero}</span></span>
                </a>
              </li>
            ))}
          </ul>
        </div>
      );
    case "identificacion":
      return (
        <IdentificationCard
          active={active}
          onDone={({ negocios, found }) =>
            onButton("identificado", { negocios }, found ? "Ya escribí mis datos" : "Escribí mis datos")
          }
        />
      );
    case "registro":
      return (
        <RegistrationCard
          active={active}
          datos={event.datos}
          onDone={({ folio, label }) => onButton("registrado", { folio, label }, "Registré mi negocio")}
        />
      );
    case "resumen_solicitud":
      return (
        <SentOr folioPrefix="/constancia/">
          {(sent) => (
            <RequestSummaryCard
              active={active}
              datos={event.datos}
              token={token}
              onDone={(folio) => {
                saveRequestDraft(null);
                sent(folio);
                onButton("enviada", { folio }, "Envié la solicitud");
              }}
            />
          )}
        </SentOr>
      );
    case "resumen_reporte":
      return (
        <ReportSummaryCard
          active={active}
          datos={event.datos}
          token={token}
          onDone={onReportSent}
        />
      );
  }
}

/** Tras enviar la solicitud muestra el enlace a la constancia (Vista 1.4). */
function SentOr({ folioPrefix, children }: { folioPrefix: string; children: (sent: (folio: string) => void) => React.ReactNode }) {
  const [folio, setFolio] = useState<string | null>(null);
  if (folio) {
    return (
      <div className="w-full rounded-xl border border-border bg-surface p-4">
        <p className="flex items-center gap-2 font-semibold text-success">
          <Check aria-hidden className="size-5" /> Solicitud enviada
        </p>
        <p className="tabular mt-1">{folio}</p>
        <ButtonLink href={`${folioPrefix}${folio}`} className="mt-3" block>
          Ver mi constancia
        </ButtonLink>
      </div>
    );
  }
  return <>{children(setFolio)}</>;
}

function Options({
  event,
  active,
  onPick,
}: {
  event: Extract<ChatEvent, { tipo: "opciones" }>;
  active: boolean;
  onPick: (valor: unknown, echo: string) => void;
}) {
  const [selected, setSelected] = useState<unknown[]>(event.seleccionadas ?? []);
  const label = (o: ChatOption) => o.etiqueta;

  if (!event.multiple) {
    return (
      <ul className="flex flex-wrap gap-2" aria-label="Opciones">
        {event.opciones.map((o) => (
          <li key={String(o.valor)}>
            <button
              type="button"
              disabled={!active}
              onClick={() => onPick(o.valor, label(o))}
              className="inline-flex min-h-touch flex-col items-start justify-center rounded-xl border-2 border-primary bg-surface px-4 py-1 text-left font-semibold text-primary disabled:border-border disabled:text-muted"
            >
              <span>{o.etiqueta}</span>
              {o.ayuda && <span className="text-sm font-normal text-muted">{o.ayuda}</span>}
            </button>
          </li>
        ))}
      </ul>
    );
  }

  const toggle = (valor: unknown) =>
    setSelected((s) => (s.includes(valor) ? s.filter((v) => v !== valor) : [...s, valor]));

  return (
    <fieldset className="flex flex-col gap-2" disabled={!active}>
      <legend className="sr-only">Marca las que apliquen</legend>
      {event.opciones.map((o) => (
        <label key={String(o.valor)} className="flex min-h-touch cursor-pointer items-center gap-3 rounded-xl border border-border bg-surface px-4">
          <input type="checkbox" className="size-6 accent-primary" checked={selected.includes(o.valor)} onChange={() => toggle(o.valor)} />
          <span>{o.etiqueta}</span>
        </label>
      ))}
      {active && (
        <Button
          disabled={!selected.length}
          onClick={() =>
            onPick(
              selected,
              event.opciones.filter((o) => selected.includes(o.valor)).map(label).join(", "),
            )
          }
        >
          Listo
        </Button>
      )}
    </fieldset>
  );
}

const SOURCE_LABEL: Record<string, string> = { ia: "IA (Gemini)", reglas: "Reglas", seguridad: "Seguridad", sistema: "Sistema" };

/** Explicabilidad: bajo cada respuesta, qué entendió el agente y quién tomó la decisión. */
function WhyAnswer({ texto, fuente }: { texto: string; fuente: string }) {
  return (
    <details className="rounded-lg border border-divider px-3 py-1 text-muted">
      <summary className="flex min-h-touch cursor-pointer items-center gap-2 font-semibold">
        <span>¿Por qué respondí esto?</span>
        <span className="rounded border border-border px-1.5 py-0.5 text-xs font-semibold">{SOURCE_LABEL[fuente] ?? fuente}</span>
      </summary>
      <p className="pb-2">{texto}</p>
    </details>
  );
}
