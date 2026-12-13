"use client";

// Tarjetas de acción del asistente de la entidad. Regla dura: el asistente prepara y la persona decide.
// Cada acción (aprobar, pedir información, rechazar, marcar entregada, cancelar duplicado, responder
// disputa, confirmar carga) se ejecuta SOLO al tocar «Confirmar», y llama al mismo método del
// repositorio que usa la ficha de la vista (con el token de la entidad en modo api).

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { CircleCheck, CircleHelp, ExternalLink, FileUp, RotateCw, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { ApiError } from "@/lib/api/client";
import { formatDate, formatDateTime, formatMoney, formatNumber } from "@/lib/format";
import type { CaseRef, ListKind } from "@/lib/entity-assistant";
import type { Repository } from "@/lib/data";
import type {
  AttentionCase,
  BatchPreview,
  BatchResult,
  DisputeAnswer,
  DisputeFile,
  DuplicateFile,
  EntityHome,
  RequestFile,
  ReviewDecision,
} from "@/types/entity";

export type CardSpec =
  | { type: "pendientes" }
  | { type: "lista"; list: ListKind }
  | { type: "caso"; ref: CaseRef; decision?: ReviewDecision | "deliver" | "cancel" }
  | { type: "carga" }
  | { type: "registro" };

export interface CardProps {
  /** Abre otra tarjeta como un mensaje nuevo del asistente. */
  onOpen: (spec: CardSpec, userText: string) => void;
}

/** Evento que avisa a Inicio y a la ficha abierta que un caso cambió desde el chat. */
export const CASE_UPDATED_EVENT = "empatia:caso-actualizado";

function notifyUpdated() {
  window.dispatchEvent(new Event(CASE_UPDATED_EVENT));
}

function errorText(error: unknown, fallback: string): string {
  if (error instanceof ApiError && error.status > 0 && error.status < 500) return error.message;
  if (error instanceof ApiError && error.status === 0) return error.message;
  if (error instanceof Error && !(error instanceof ApiError) && error.message) return error.message;
  return fallback;
}

type Load<T> = { status: "loading" } | { status: "error" } | { status: "missing" } | { status: "ready"; data: T };

/** Carga los datos de una tarjeta desde el repositorio (mock o api). */
function useCardData<T>(load: (repo: Repository) => Promise<T | null>): [Load<T>, () => void] {
  const [state, setState] = useState<Load<T>>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const loadRef = useRef(load);
  useEffect(() => {
    let active = true;
    import("@/lib/data")
      .then(({ repo }) => loadRef.current(repo))
      .then((data) => active && setState(data === null ? { status: "missing" } : { status: "ready", data }))
      .catch(() => active && setState({ status: "error" }));
    return () => {
      active = false;
    };
  }, [attempt]);
  return [state, () => { setState({ status: "loading" }); setAttempt((n) => n + 1); }];
}

function CardFrame({ title, children, href }: { title: string; children: ReactNode; href?: string }) {
  return (
    <div className="flex w-full flex-col gap-3 rounded-xl border border-border bg-surface p-3">
      <div className="flex items-start justify-between gap-2">
        <p className="font-semibold">{title}</p>
        {href && (
          <Link href={href} className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-primary underline-offset-4 hover:underline">
            Ver ficha <ExternalLink aria-hidden className="size-4" />
          </Link>
        )}
      </div>
      {children}
    </div>
  );
}

function Loading({ text = "Buscando…" }: { text?: string }) {
  return <p className="text-sm text-muted" role="status">{text}</p>;
}

function LoadProblem({ state, retry, missing }: { state: Load<unknown>; retry: () => void; missing: string }) {
  if (state.status === "loading") return <Loading />;
  if (state.status === "missing") return <p>{missing}</p>;
  return (
    <div className="flex flex-col gap-2">
      <p className="text-danger">No pude traer la información.</p>
      <Button variant="secondary" onClick={retry} icon={<RotateCw aria-hidden className="size-5" />}>Intentar de nuevo</Button>
    </div>
  );
}

function Done({ children }: { children: ReactNode }) {
  return (
    <p className="flex items-start gap-2 font-semibold text-success" role="status">
      <CircleCheck aria-hidden className="mt-0.5 size-5 shrink-0" /> <span>{children}</span>
    </p>
  );
}

function Rows({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
      {rows.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-muted">{label}</dt>
          <dd className="min-w-0 break-words">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Panel de confirmación: nada se guarda hasta tocar «Confirmar». */
function Confirm({
  question,
  children,
  confirmLabel,
  pending,
  error,
  danger,
  onConfirm,
  onBack,
}: {
  question: string;
  children?: ReactNode;
  confirmLabel: string;
  pending: boolean;
  error: string | null;
  danger?: boolean;
  onConfirm: () => void;
  onBack: () => void;
}) {
  return (
    <div className="flex flex-col gap-2 rounded-lg border-2 border-primary bg-background p-3">
      <p className="font-semibold">{question}</p>
      {children}
      {error && <p role="alert" className="text-sm font-semibold text-danger">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <Button variant={danger ? "danger" : "primary"} onClick={onConfirm} pending={pending} pendingLabel="Guardando…">{confirmLabel}</Button>
        <Button variant="quiet" onClick={onBack} disabled={pending}>Volver</Button>
      </div>
      <p className="text-xs text-muted">Preparado por el asistente. La decisión es tuya y queda a tu nombre.</p>
    </div>
  );
}

/* ---------- ¿Qué tengo pendiente? ---------- */

const LIST_OF: Record<string, ListKind | undefined> = { solicitudes: "solicitudes", duplicados: "duplicados", disputas: "disputas" };

export function PendingCard({ onOpen }: CardProps) {
  const [state, retry] = useCardData<EntityHome>((repo) => repo.getEntityHome());
  return (
    <CardFrame title="Lo que necesita tu atención">
      {state.status !== "ready" ? (
        <LoadProblem state={state} retry={retry} missing="No hay pendientes." />
      ) : state.data.attention.length === 0 ? (
        <p>No tienes pendientes. ¡Todo al día!</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {state.data.attention.map((item) => {
            const list = LIST_OF[item.kind];
            return (
              <li key={item.kind} className="flex flex-wrap items-center justify-between gap-2 border-b border-divider pb-2 last:border-0 last:pb-0">
                <span>
                  {item.count !== undefined && <strong className="tabular">{formatNumber(item.count)} </strong>}
                  {item.text}
                  <span className={`ml-2 text-xs font-semibold ${item.tone === "warning" ? "text-warning" : "text-muted"}`}>{item.tag}</span>
                </span>
                {list && (
                  <Button variant="secondary" className="min-h-10 px-3 text-sm" onClick={() => onOpen({ type: "lista", list }, item.actionLabel)}>
                    {item.actionLabel}
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </CardFrame>
  );
}

/* ---------- Listas de casos ---------- */

const LIST_TITLE: Record<ListKind, string> = {
  solicitudes: "Solicitudes por revisar",
  duplicados: "Alertas de duplicado sin resolver",
  disputas: "Disputas «No lo recibí» por responder",
};

function refOf(list: ListKind, c: AttentionCase): CaseRef {
  if (list === "solicitudes") return { type: "solicitud", folio: c.folio };
  if (list === "disputas") return { type: "disputa", id: c.id };
  return { type: "alerta", id: c.id };
}

export function CaseListCard({ list, onOpen }: CardProps & { list: ListKind }) {
  const [state, retry] = useCardData<AttentionCase[]>((repo) => repo.getAttentionCases(list));
  return (
    <CardFrame title={LIST_TITLE[list]}>
      {state.status !== "ready" ? (
        <LoadProblem state={state} retry={retry} missing="No hay casos." />
      ) : state.data.length === 0 ? (
        <p>No hay casos pendientes aquí.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {state.data.map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-2 border-b border-divider pb-2 last:border-0 last:pb-0">
              <span className="min-w-0 text-sm">
                <span className="tabular block font-semibold">{c.folio}</span>
                {c.title} · <span className="tabular">{c.doc}</span>
                <span className="block text-muted">{c.detail}</span>
              </span>
              <Button variant="secondary" className="min-h-10 shrink-0 px-3 text-sm" onClick={() => onOpen({ type: "caso", ref: refOf(list, c) }, `Abrir ${c.folio}`)}>
                Revisar aquí
              </Button>
            </li>
          ))}
        </ul>
      )}
    </CardFrame>
  );
}

/* ---------- Solicitud: revisar, decidir y marcar entregada ---------- */

const DECISION_COPY: Record<ReviewDecision, { label: string; question: string; done: string }> = {
  approve: { label: "Aprobar", question: "¿Apruebas esta solicitud?", done: "Aprobada" },
  request_info: { label: "Pedir información", question: "¿Le pides más información a la persona?", done: "Información pendiente" },
  reject: { label: "Rechazar", question: "¿Rechazas esta solicitud?", done: "Rechazada" },
};

export function RequestCard({ folio, initial, onOpen }: CardProps & { folio: string; initial?: ReviewDecision | "deliver" }) {
  const [state, retry] = useCardData<RequestFile>((repo) => repo.getRequestFile(folio));
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [step, setStep] = useState<ReviewDecision | "deliver" | null>(initial ?? null);
  const [reason, setReason] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [decided, setDecided] = useState<{ label: string; message: string } | null>(null);
  const [delivered, setDelivered] = useState<{ message: string; alertId?: string } | null>(null);

  if (state.status !== "ready") {
    return (
      <CardFrame title={`Solicitud ${folio}`}>
        <LoadProblem state={state} retry={retry} missing="No encontré esa solicitud. Puede que ya se haya resuelto o que no sea de tu entidad." />
      </CardFrame>
    );
  }
  const file = state.data;
  const status = decided?.label ?? file.decided;
  const approved = /aprob/i.test(status ?? "") && !/entregad/i.test(file.statusLabel);

  async function decide(decision: ReviewDecision) {
    if (decision !== "approve" && reason.trim().length < 3) {
      setError("Escribe el motivo para la persona.");
      return;
    }
    setPending(true);
    setError(null);
    try {
      const { repo } = await import("@/lib/data");
      const message = await repo.reviewRequest(file.folio, decision, checked, reason.trim() || undefined);
      setDecided({ label: DECISION_COPY[decision].done, message });
      setStep(null);
      notifyUpdated();
    } catch (e) {
      setError(errorText(e, "No pude guardar la decisión. Intenta de nuevo."));
    } finally {
      setPending(false);
    }
  }

  async function deliver() {
    setPending(true);
    setError(null);
    try {
      const { repo } = await import("@/lib/data");
      const out = await repo.markDelivered(file.folio);
      setDelivered(out.status === "duplicate" ? { message: out.message, alertId: out.alertId } : { message: out.message });
      setStep(null);
      notifyUpdated();
    } catch (e) {
      setError(errorText(e, "No pude marcarla como entregada. Intenta de nuevo."));
    } finally {
      setPending(false);
    }
  }

  const back = () => { setStep(null); setError(null); };
  const canDecide = !status;
  // Si pidieron «apruébala» sobre una solicitud ya decidida, no se muestra la confirmación.
  const showStep = step && ((step === "deliver" && approved && !delivered) || (step !== "deliver" && canDecide && !decided));

  return (
    <CardFrame title={`Solicitud de ${file.supportLabel.toLowerCase()}`} href={`/entidades/solicitudes/${encodeURIComponent(file.folio)}`}>
      <Rows
        rows={[
          ["Folio", <span key="f" className="tabular">{file.folio}</span>],
          ["Documento", <span key="d" className="tabular">{file.doc}</span>],
          ["Dónde", file.place],
          ["Programa", file.programName ?? "Sin programa asignado"],
          ...(file.suggestedAmount !== undefined ? [["Monto", <span key="m" className="tabular">{formatMoney(file.suggestedAmount)}</span>] as [string, ReactNode]] : []),
          ["Espera", file.daysWaiting === 0 ? "Llegó hoy" : `${file.daysWaiting} días`],
          ["Estado", <strong key="s">{status ?? file.statusLabel}</strong>],
        ]}
      />
      <ul className="flex flex-col gap-1 text-sm" aria-label="Verificaciones automáticas">
        {file.checks.map((c) => (
          <li key={c.label} className="flex items-center gap-2">
            {c.ok === true ? <CircleCheck aria-hidden className="size-4 text-success" /> : c.ok === false ? <TriangleAlert aria-hidden className="size-4 text-warning" /> : <CircleHelp aria-hidden className="size-4 text-muted" />}
            <span>{c.label}</span>
          </li>
        ))}
      </ul>
      {file.narrative && <blockquote className="border-l-4 border-divider pl-2 text-sm">«{file.narrative}»</blockquote>}

      {canDecide && !decided && (
        <fieldset className="flex flex-col gap-1">
          <legend className="mb-1 text-sm font-semibold">Lista de verificación</legend>
          {file.checklist.map((item) => (
            <label key={item.code} className="flex min-h-10 cursor-pointer items-center gap-2 text-sm">
              <input type="checkbox" className="size-5 accent-primary" checked={Boolean(checked[item.code])} onChange={() => setChecked((c) => ({ ...c, [item.code]: !c[item.code] }))} />
              {item.label}
            </label>
          ))}
        </fieldset>
      )}

      {decided && <Done>{decided.message}</Done>}
      {delivered && (delivered.alertId ? (
        <div className="flex flex-col gap-2">
          <p className="flex items-start gap-2 font-semibold text-warning" role="status"><TriangleAlert aria-hidden className="mt-0.5 size-5 shrink-0" /> {delivered.message} No se registró la entrega.</p>
          <Button variant="secondary" onClick={() => onOpen({ type: "caso", ref: { type: "alerta", id: delivered.alertId! } }, "Ver la alerta de duplicado")}>Ver la alerta</Button>
        </div>
      ) : <Done>{delivered.message}</Done>)}

      {showStep && step !== "deliver" ? (
        <Confirm
          question={`${DECISION_COPY[step].question} (${file.folio})`}
          confirmLabel={`Confirmar: ${DECISION_COPY[step].label.toLowerCase()}`}
          pending={pending}
          error={error}
          danger={step === "reject"}
          onConfirm={() => void decide(step)}
          onBack={back}
        >
          {step !== "approve" && (
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-semibold">Motivo para la persona (lo verá en Mi espacio)</span>
              <textarea value={reason} maxLength={1000} rows={3} onChange={(e) => { setReason(e.target.value); setError(null); }} className="rounded-lg border border-field bg-surface p-2" />
            </label>
          )}
          {step === "approve" && Object.values(checked).filter(Boolean).length < file.checklist.length && (
            <p className="text-sm text-warning">Aún no marcas toda la lista de verificación.</p>
          )}
        </Confirm>
      ) : showStep && step === "deliver" ? (
        <Confirm
          question={`¿Marcas ${file.folio} como entregada${file.suggestedAmount !== undefined ? ` por ${formatMoney(file.suggestedAmount)}` : ""}?`}
          confirmLabel="Confirmar entrega"
          pending={pending}
          error={error}
          onConfirm={() => void deliver()}
          onBack={back}
        >
          <p className="text-sm text-muted">Se crea la entrega con fecha de hoy. Si la persona ya recibió este tipo de apoyo, te aviso y no se registra.</p>
        </Confirm>
      ) : canDecide && !decided ? (
        <div className="flex flex-wrap gap-2">
          <Button className="min-h-10 px-3 text-sm" onClick={() => setStep("approve")}>Aprobar</Button>
          <Button variant="secondary" className="min-h-10 px-3 text-sm" onClick={() => setStep("request_info")}>Pedir información</Button>
          <Button variant="danger" className="min-h-10 px-3 text-sm" onClick={() => setStep("reject")}>Rechazar</Button>
        </div>
      ) : approved && !delivered ? (
        <Button className="min-h-10 self-start px-3 text-sm" onClick={() => setStep("deliver")}>Marcar como entregada</Button>
      ) : null}
      {!step && error && <p role="alert" className="text-sm font-semibold text-danger">{error}</p>}
    </CardFrame>
  );
}

/* ---------- Disputa «No lo recibí» ---------- */

const ANSWERS: { value: DisputeAnswer; label: string }[] = [
  { value: "answered", label: "Sí se entregó" },
  { value: "corrected", label: "Corregimos la entrega" },
  { value: "acknowledged", label: "No se entregó" },
];

export function DisputeCard({ id }: CardProps & { id: string }) {
  const [state, retry] = useCardData<DisputeFile>((repo) => repo.getDispute(id));
  const [answer, setAnswer] = useState<DisputeAnswer | null>(null);
  const [text, setText] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  if (state.status !== "ready") {
    return (
      <CardFrame title="Disputa «No lo recibí»">
        <LoadProblem state={state} retry={retry} missing="No encontré esa disputa. Puede que ya esté respondida." />
      </CardFrame>
    );
  }
  const d = state.data;

  async function send() {
    if (!answer) return;
    setPending(true);
    setError(null);
    try {
      const { repo } = await import("@/lib/data");
      setDone(await repo.answerDispute(d.id, answer, text.trim()));
      setConfirming(false);
      notifyUpdated();
    } catch (e) {
      setError(errorText(e, "No pude enviar la respuesta. Intenta de nuevo."));
    } finally {
      setPending(false);
    }
  }

  return (
    <CardFrame title="Disputa «No lo recibí»" href={`/entidades/disputas/${encodeURIComponent(d.id)}`}>
      <Rows
        rows={[
          ["Entrega", <span key="f" className="tabular">{d.deliveryFolio}</span>],
          ["Documento", <span key="d" className="tabular">{d.doc}</span>],
          ["Apoyo", `${d.supportLabel} · ${d.programName}`],
          ...(d.amount !== undefined ? [["Valor", <span key="v" className="tabular">{formatMoney(d.amount)}</span>] as [string, ReactNode]] : []),
          ["Entregado", <span key="e" className="tabular">{formatDate(d.deliveredAt)}</span>],
          ...(d.receiptCode ? [["Comprobante", <span key="c" className="tabular">{d.receiptCode}</span>] as [string, ReactNode]] : []),
          ["Lo que dijo", d.citizenComment ? `«${d.citizenComment}»` : "Sin comentario."],
          ["Responde antes de", <strong key="p" className="tabular">{formatDateTime(d.dueAt)}</strong>],
        ]}
      />
      {done ? (
        <Done>{done}</Done>
      ) : confirming && answer ? (
        <Confirm
          question={`¿Envías esta respuesta («${ANSWERS.find((a) => a.value === answer)?.label}»)?`}
          confirmLabel="Confirmar y enviar"
          pending={pending}
          error={error}
          onConfirm={() => void send()}
          onBack={() => setConfirming(false)}
        >
          <blockquote className="border-l-4 border-divider pl-2 text-sm">«{text.trim()}»</blockquote>
          <p className="text-sm text-muted">La persona la verá en Mi espacio y el ente de control puede leerla.</p>
        </Confirm>
      ) : (
        <div className="flex flex-col gap-2">
          <fieldset className="flex flex-col gap-1">
            <legend className="mb-1 text-sm font-semibold">¿Qué pasó con la entrega?</legend>
            {ANSWERS.map((a) => (
              <label key={a.value} className="flex min-h-10 cursor-pointer items-center gap-2 text-sm">
                <input type="radio" name={`respuesta-${d.id}`} className="size-5 accent-primary" checked={answer === a.value} onChange={() => { setAnswer(a.value); setError(null); }} />
                {a.label}
              </label>
            ))}
          </fieldset>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-semibold">Respuesta para la persona</span>
            <textarea value={text} maxLength={2000} rows={3} onChange={(e) => { setText(e.target.value); setError(null); }} className="rounded-lg border border-field bg-surface p-2" />
          </label>
          {error && <p role="alert" className="text-sm font-semibold text-danger">{error}</p>}
          <Button
            className="min-h-10 self-start px-3 text-sm"
            onClick={() => {
              if (!answer) return setError("Elige qué pasó con la entrega.");
              if (text.trim().length < 3) return setError("Escribe tu respuesta para la persona.");
              setConfirming(true);
            }}
          >
            Revisar respuesta
          </Button>
        </div>
      )}
    </CardFrame>
  );
}

/* ---------- Alerta de posible duplicado ---------- */

export function DuplicateCard({ id, initialCancel }: CardProps & { id: string; initialCancel?: boolean }) {
  const [state, retry] = useCardData<DuplicateFile>((repo) => repo.getDuplicateAlert(id));
  const [confirming, setConfirming] = useState(Boolean(initialCancel));
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  if (state.status !== "ready") {
    return (
      <CardFrame title="Alerta de posible duplicado">
        <LoadProblem state={state} retry={retry} missing="No encontré esa alerta. Puede que ya esté resuelta." />
      </CardFrame>
    );
  }
  const a = state.data;

  async function cancel() {
    setPending(true);
    setError(null);
    try {
      const { repo } = await import("@/lib/data");
      setDone(await repo.cancelDuplicate(a.id));
      setConfirming(false);
      notifyUpdated();
    } catch (e) {
      setError(errorText(e, "No pude resolver la alerta. Intenta de nuevo."));
    } finally {
      setPending(false);
    }
  }

  return (
    <CardFrame title="Alerta de posible duplicado" href={`/entidades/alertas/${encodeURIComponent(a.id)}`}>
      <p className="flex items-start gap-2 font-semibold text-warning"><TriangleAlert aria-hidden className="mt-0.5 size-5 shrink-0" /> {a.message}</p>
      <Rows rows={[["Documento", <span key="d" className="tabular">{a.doc}</span>], ["Apoyo", a.supportLabel], ["Alerta creada", <span key="c" className="tabular">{formatDateTime(a.createdAt)}</span>]]} />
      <p className="text-sm text-muted">Por privacidad no muestro quién hizo la entrega anterior ni por cuánto.</p>
      {done ? (
        <Done>{done}</Done>
      ) : confirming ? (
        <Confirm
          question="¿Cancelas la entrega nueva? No se registra y cuenta como duplicado evitado."
          confirmLabel="Confirmar cancelación"
          danger
          pending={pending}
          error={error}
          onConfirm={() => void cancel()}
          onBack={() => setConfirming(false)}
        />
      ) : (
        <Button variant="danger" className="min-h-10 self-start px-3 text-sm" onClick={() => setConfirming(true)}>Cancelar la entrega duplicada</Button>
      )}
    </CardFrame>
  );
}

/* ---------- Carga masiva ---------- */

export function BatchCard() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<BatchPreview | null>(null);
  const [result, setResult] = useState<BatchResult | null>(null);
  const [pending, setPending] = useState<"preview" | "confirm" | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function load(file?: File) {
    setPending("preview");
    setError(null);
    try {
      const [{ repo, dataSource }, { readCsvHeaders }, { demoBatchFile, DEMO_BATCH_NAME }] = await Promise.all([
        import("@/lib/data"),
        import("@/components/features/batch/csv"),
        import("@/lib/data/demo-batch"),
      ]);
      // El archivo nunca pasa por un modelo: va directo al mismo endpoint de la vista Cargar archivo.
      const real = file ?? (dataSource === "api" ? demoBatchFile() : undefined);
      const name = file?.name ?? DEMO_BATCH_NAME;
      const headers = real ? await readCsvHeaders(real) : undefined;
      setPreview(await repo.previewBatch({ name, headers, file: real }));
    } catch (e) {
      setError(errorText(e, "No pude leer el archivo. Revisa que sea la plantilla en CSV."));
    } finally {
      setPending(null);
    }
  }

  async function confirm() {
    if (!preview) return;
    setPending("confirm");
    setError(null);
    try {
      const { repo } = await import("@/lib/data");
      // Desde el chat los posibles duplicados se excluyen; para registrarlos con justificación, usa la vista.
      const decisions = preview.duplicates.map((d) => ({ row: d.row, action: "excluir" as const }));
      setResult(await repo.confirmBatch(preview.batchId, decisions));
      setConfirming(false);
      notifyUpdated();
    } catch (e) {
      setError(errorText(e, "No pude confirmar la carga. Intenta de nuevo."));
    } finally {
      setPending(null);
    }
  }

  return (
    <CardFrame title="Cargar entregas desde un archivo" href="/entidades/carga">
      {result ? (
        <Done>
          Lote <span className="tabular">{result.folio}</span>: {formatNumber(result.registered)} entregas registradas y {formatNumber(result.excluded)} filas excluidas.
        </Done>
      ) : !preview ? (
        <div className="flex flex-col gap-2">
          <p className="text-sm">Elige el CSV con la plantilla oficial. Te muestro qué filas están listas antes de guardar nada.</p>
          <input ref={inputRef} type="file" accept=".csv,.xlsx" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) void load(f); }} />
          <div className="flex flex-wrap gap-2">
            <Button className="min-h-10 px-3 text-sm" icon={<FileUp aria-hidden className="size-4" />} pending={pending === "preview"} pendingLabel="Leyendo…" onClick={() => inputRef.current?.click()}>Elegir archivo</Button>
            <Button variant="secondary" className="min-h-10 px-3 text-sm" disabled={pending !== null} onClick={() => void load()}>Usar el de ejemplo</Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <Rows
            rows={[
              ["Archivo", preview.fileName],
              ["Filas", <span key="t" className="tabular">{formatNumber(preview.totalRows)}</span>],
              ["Listas", <strong key="r" className="tabular text-success">{formatNumber(preview.ready)}</strong>],
              ["Con errores", <span key="e" className="tabular">{formatNumber(preview.errors.length)}</span>],
              ["Posibles duplicados", <span key="d" className="tabular">{formatNumber(preview.duplicates.length)}</span>],
            ]}
          />
          <p className="text-sm text-muted">
            Columnas: {preview.columns.map((c) => `${c.header} → ${c.suggested}`).join(" · ")}
          </p>
          {confirming ? (
            <Confirm
              question={`¿Registras ${formatNumber(preview.ready)} entregas? Las filas con errores y los posibles duplicados quedan por fuera.`}
              confirmLabel="Confirmar carga"
              pending={pending === "confirm"}
              error={error}
              onConfirm={() => void confirm()}
              onBack={() => setConfirming(false)}
            >
              <p className="text-sm text-muted">Para registrar un duplicado con justificación, abre la vista Cargar archivo.</p>
            </Confirm>
          ) : (
            <div className="flex flex-wrap gap-2">
              <Button className="min-h-10 px-3 text-sm" onClick={() => setConfirming(true)}>Revisar y confirmar</Button>
              <Button variant="quiet" className="min-h-10 text-sm" onClick={() => setPreview(null)}>Elegir otro archivo</Button>
            </div>
          )}
        </div>
      )}
      {error && !confirming && <p role="alert" className="text-sm font-semibold text-danger">{error}</p>}
    </CardFrame>
  );
}

/** Registrar una entrega individual (Vista 2.6): el formulario vive en su pantalla; aquí solo se abre. */
function NewDeliveryCard() {
  return (
    <CardFrame title="Registrar una entrega">
      <p className="text-sm text-muted">Programa, beneficiario, apoyo, ubicación y base legal. Al guardar reviso si la persona ya recibió ese apoyo, sin decirte de qué entidad.</p>
      <Link href="/entidades/entregas/nueva" className="inline-flex min-h-touch items-center justify-center gap-2 rounded-lg bg-primary px-4 font-semibold text-white hover:bg-primary-hover">
        Abrir el formulario <ExternalLink aria-hidden className="size-4" />
      </Link>
    </CardFrame>
  );
}

/** Pinta la tarjeta que corresponde a cada especificación. */
export function AssistantCard({ spec, onOpen }: CardProps & { spec: CardSpec }) {
  switch (spec.type) {
    case "pendientes":
      return <PendingCard onOpen={onOpen} />;
    case "lista":
      return <CaseListCard list={spec.list} onOpen={onOpen} />;
    case "carga":
      return <BatchCard />;
    case "registro":
      return <NewDeliveryCard />;
    case "caso": {
      const { ref, decision } = spec;
      if (ref.type === "solicitud") return <RequestCard folio={ref.folio} initial={decision === "cancel" ? undefined : decision} onOpen={onOpen} />;
      if (ref.type === "disputa") return <DisputeCard id={ref.id} onOpen={onOpen} />;
      return <DuplicateCard id={ref.id} initialCancel={decision === "cancel"} onOpen={onOpen} />;
    }
  }
}
