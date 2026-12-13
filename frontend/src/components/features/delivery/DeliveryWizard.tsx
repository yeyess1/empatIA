"use client";

import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, FileCheck2, RotateCw, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { Steps } from "@/components/ui/Steps";
import { ApiError } from "@/lib/api/client";
import { STEP_TITLES } from "@/lib/delivery-catalog";
import type { DeliveryContext, DeliveryDraft, DuplicateAlert, DuplicateResolution } from "@/types/delivery";
import { DeliveryDone, type Outcome } from "./DeliveryDone";
import { DeliverySummary } from "./DeliverySummary";
import { DuplicatePanel } from "./DuplicatePanel";
import { StepBeneficiary } from "./StepBeneficiary";
import { StepLegal } from "./StepLegal";
import { StepPlace } from "./StepPlace";
import { StepProgram } from "./StepProgram";
import { StepSupport } from "./StepSupport";
import { agreementProblems, EMPTY_DRAFT, todayColombia, validateStep, type DeliveryErrors } from "./validation";

const TOTAL = STEP_TITLES.length;

const loadData = () => import("@/lib/data/delivery-registration").then((m) => m.deliveryData);

function message(error: unknown, fallback: string): string {
  return error instanceof ApiError && error.status < 500 ? error.message : fallback;
}

/** Vista 2.6 · Registro de una entrega individual en 6 pasos, con alerta de duplicado antes de guardar. */
export function DeliveryWizard() {
  const [ctx, setCtx] = useState<DeliveryContext | null | "error">(null);
  const [attempt, setAttempt] = useState(0);
  const [draft, setDraft] = useState<DeliveryDraft>(EMPTY_DRAFT);
  const [step, setStep] = useState(1);
  const [errors, setErrors] = useState<DeliveryErrors>({});
  const [alert, setAlert] = useState<DuplicateAlert | null>(null);
  const [busy, setBusy] = useState<"save" | "cancel" | "register" | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);

  useEffect(() => {
    let active = true;
    loadData()
      .then((d) => d.getContext())
      .then((c) => active && setCtx(c))
      .catch(() => active && setCtx("error"));
    return () => { active = false; };
  }, [attempt]);

  if (ctx === null) return <Notice tone="loading" title="Cargando programas y convenio…" />;
  if (ctx === "error") {
    return (
      <Notice tone="error" title="No pudimos cargar los datos de tu entidad" action={<Button variant="secondary" onClick={() => { setCtx(null); setAttempt((n) => n + 1); }} icon={<RotateCw aria-hidden className="size-5" />}>Reintentar</Button>}>
        Revisa tu conexión e intenta de nuevo.
      </Notice>
    );
  }

  const update = (patch: Partial<DeliveryDraft>) => {
    setDraft((d) => ({ ...d, ...patch }));
    setErrors({});
    setProblem(null);
    setAlert(null);
  };
  const goTo = (n: number) => {
    setErrors({});
    setProblem(null);
    setStep(n);
    window.scrollTo({ top: 0 });
  };

  async function save(resolution?: DuplicateResolution) {
    if (typeof ctx !== "object" || !ctx) return;
    setBusy(resolution ? "register" : "save");
    setProblem(null);
    try {
      const result = await (await loadData()).submit(draft, ctx, resolution);
      if (result.kind === "duplicate") setAlert(result.alert);
      else setOutcome({ kind: "created", receipt: result.receipt });
    } catch (error) {
      setProblem(message(error, "No pudimos guardar la entrega. Tus datos siguen aquí: intenta de nuevo."));
    } finally {
      setBusy(null);
    }
  }

  async function cancelDuplicate() {
    if (!alert) return;
    setBusy("cancel");
    try {
      const text = await (await loadData()).cancelAlert(alert.alertId);
      setAlert(null);
      setOutcome({ kind: "cancelled", message: text });
    } catch (error) {
      setProblem(message(error, "No pudimos cancelar. Intenta de nuevo."));
    } finally {
      setBusy(null);
    }
  }

  function next() {
    if (typeof ctx !== "object" || !ctx) return;
    const found = validateStep(step, draft, ctx);
    if (step === 5 && ctx.legalBasis === null) found.agreement = "Tu entidad no está habilitada para registrar entregas.";
    if (step === 5 && agreementProblems(draft, ctx).length) found.agreement = agreementProblems(draft, ctx).join(" ");
    setErrors(found);
    if (Object.keys(found).length) return;
    if (step < TOTAL) return goTo(step + 1);
    void save();
  }

  if (outcome) {
    return (
      <DeliveryDone
        outcome={outcome}
        onAnother={() => { setOutcome(null); setDraft({ ...EMPTY_DRAFT, deliveredAt: todayColombia() }); goTo(1); }}
        onRetry={() => { setOutcome(null); goTo(1); }}
      />
    );
  }

  const props = { draft, ctx, errors, onChange: update };
  return (
    <>
    <LegalHeader ctx={ctx} />
    <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="min-w-0">
        <Steps current={step} total={TOTAL} title={STEP_TITLES[step - 1]} />
        <div className="mt-6">
          {step === 1 && <StepProgram {...props} />}
          {step === 2 && <StepBeneficiary {...props} />}
          {step === 3 && <StepSupport {...props} />}
          {step === 4 && <StepPlace {...props} />}
          {step === 5 && <StepLegal {...props} />}
          {step === 6 && (
            <div className="flex flex-col gap-4">
              <div>
                <h2 className="font-serif text-xl font-semibold">Revisa antes de guardar</h2>
                <p className="mt-1 text-muted">Al guardar revisamos si la persona ya recibió este tipo de apoyo de cualquier entidad.</p>
              </div>
              <DeliverySummary draft={draft} ctx={ctx} title="Datos de la entrega" />
              {alert && (
                <DuplicatePanel
                  alert={alert}
                  busy={busy === "cancel" || busy === "register" ? busy : null}
                  onCancel={cancelDuplicate}
                  onRegister={(justification) => save({ alertId: alert.alertId, justification })}
                  onChangeSupport={() => { setAlert(null); goTo(1); }}
                />
              )}
            </div>
          )}
        </div>
        {problem && <p role="alert" className="mt-4 font-semibold text-danger">{problem}</p>}
        {!alert && (
          <div className="mt-8 flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
            {step > 1 ? (
              <Button variant="secondary" onClick={() => goTo(step - 1)} icon={<ArrowLeft aria-hidden className="size-5" />}>Atrás</Button>
            ) : <span />}
            <Button
              onClick={next}
              pending={busy === "save"}
              pendingLabel="Revisando duplicados…"
              icon={step === TOTAL ? <FileCheck2 aria-hidden className="size-5" /> : <ArrowRight aria-hidden className="size-5" />}
            >
              {step === TOTAL ? "Revisar y guardar" : "Siguiente"}
            </Button>
          </div>
        )}
      </div>
      {step < TOTAL && (
        <aside className="hidden lg:block">
          <div className="sticky top-8">
            <DeliverySummary draft={draft} ctx={ctx} />
          </div>
        </aside>
      )}
    </div>
    </>
  );
}

/** Encabezado automático: entidad, a nombre de quién actúa, convenio y vigencia. */
function LegalHeader({ ctx }: { ctx: DeliveryContext }) {
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-border bg-surface p-4 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <p className="tabular text-xs tracking-widest text-muted uppercase">Encabezado automático</p>
        <p className="mt-1 font-semibold">{ctx.header}</p>
      </div>
      {ctx.legalBasisLabel && (
        <span className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-md border border-success px-2 py-0.5 text-sm font-semibold text-success sm:self-center">
          <ShieldCheck aria-hidden className="size-4" /> {ctx.legalBasisLabel}
        </span>
      )}
    </div>
  );
}
