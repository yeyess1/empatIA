"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, Flag } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { toIsoDate } from "@/components/ui/DateSelect";
import { Steps } from "@/components/ui/Steps";
import { useCitizenSession } from "@/hooks/useCitizenSession";
import { ApiError } from "@/lib/api/client";
import { readReportDraft, saveReportDraft, type ReportDraft } from "@/lib/drafts";
import { saveSessionValue, STORAGE_KEYS } from "@/lib/session";
import type { Delivery, ReportTargets } from "@/types";
import { ReportStepPrivacy } from "./ReportStepPrivacy";
import { ReportStepWhat } from "./ReportStepWhat";
import { ReportStepWhere } from "./ReportStepWhere";
import { REPORT_TITLES, validateReportStep, type ReportErrors } from "./validation";

const TOTAL = REPORT_TITLES.length;
const EMPTY_TARGETS: ReportTargets = { entities: [], programs: [] };

function readDisputedDelivery(): string {
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEYS.disputedDelivery);
    return raw ? (JSON.parse(raw) as string) : "";
  } catch {
    return "";
  }
}

/** Formulario ciudadano para notificar un incidente o irregularidad en 3 pasos. */
export function ReportWizard() {
  const router = useRouter();
  const session = useCitizenSession();
  const [draft, setDraft] = useState<ReportDraft>(() => {
    const saved = readReportDraft();
    const disputed = readDisputedDelivery();
    if (disputed && !saved.deliveryFolio) {
      return { ...saved, kind: saved.kind ?? "no_recibido", anonymous: false, deliveryFolio: disputed };
    }
    return saved;
  });
  const [targets, setTargets] = useState<ReportTargets>(EMPTY_TARGETS);
  const [loadedDeliveries, setLoadedDeliveries] = useState<{ token: string; items: Delivery[] }>({ token: "", items: [] });
  const [errors, setErrors] = useState<ReportErrors>({});
  const [status, setStatus] = useState<"idle" | "sending" | "error">("idle");
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => saveReportDraft(draft), [draft]);

  useEffect(() => {
    let active = true;
    import("@/lib/data")
      .then(({ repo }) => repo.getReportTargets(draft.city))
      .then((res) => active && setTargets(res))
      .catch(() => active && setTargets(EMPTY_TARGETS));
    return () => {
      active = false;
    };
  }, [draft.city]);

  const activeToken = session.status === "active" ? session.session.token : undefined;
  useEffect(() => {
    if (!activeToken) return;
    let active = true;
    import("@/lib/data")
      .then(({ repo }) => repo.getSpace(activeToken))
      .then((space) => active && setLoadedDeliveries({ token: activeToken, items: space.deliveries }))
      .catch(() => active && setLoadedDeliveries({ token: activeToken, items: [] }));
    return () => {
      active = false;
    };
  }, [activeToken]);

  const deliveries = activeToken && loadedDeliveries.token === activeToken ? loadedDeliveries.items : [];

  const update = (patch: Partial<ReportDraft>) => {
    setDraft((d) => ({ ...d, ...patch }));
    setErrors((current) => {
      const next = { ...current };
      for (const key of ["kind", "story", "city", "approxDate"] as const) {
        if (key in patch) delete next[key];
      }
      if ("anonymous" in patch) delete next.identity;
      return next;
    });
  };

  const goTo = (step: number) => {
    setErrors({});
    setDraft((d) => ({ ...d, step }));
    window.scrollTo({ top: 0 });
  };

  async function next() {
    const hasSession = session.status === "active";
    const found = validateReportStep(draft.step, draft, hasSession);
    setErrors(found);
    if (Object.keys(found).length) return;
    if (draft.step < TOTAL) return goTo(draft.step + 1);

    if (!draft.kind || !draft.city) return goTo(1);
    setStatus("sending");
    setProblem(null);
    try {
      const { repo } = await import("@/lib/data");
      const certificate = await repo.createReport({
        kind: draft.kind,
        story: draft.story.trim(),
        anonymous: draft.anonymous,
        city: draft.city,
        comuna: draft.comuna || undefined,
        neighborhood: draft.neighborhood.trim() || undefined,
        approxDate: toIsoDate(draft.approxDate) ?? undefined,
        entityId: draft.entityId || undefined,
        programId: draft.programId || undefined,
        deliveryFolio: !draft.anonymous ? draft.deliveryFolio || undefined : undefined,
        token: !draft.anonymous && session.status === "active" ? session.session.token : undefined,
        origin: "formulario",
      });
      saveReportDraft(null);
      saveSessionValue(STORAGE_KEYS.disputedDelivery, null);
      router.push(`/constancia/${certificate.folio}`);
    } catch (error) {
      setProblem(error instanceof ApiError && error.status >= 400 && error.status < 500 ? error.message : null);
      setStatus("error");
    }
  }

  return (
    <div className="flex flex-1 flex-col">
      {draft.step > 1 && (
        <Button
          variant="quiet"
          className="-ml-2 self-start"
          onClick={() => goTo(draft.step - 1)}
          icon={<ArrowLeft aria-hidden className="size-5" />}
        >
          Atrás
        </Button>
      )}
      <h1 className="mt-1 font-serif text-2xl font-semibold">Reportar algo irregular</h1>
      <p className="mt-1 text-muted">Cuéntanos qué pasó. Puedes hacerlo de forma anónima.</p>
      <div className="mt-3">
        <Steps current={draft.step} total={TOTAL} title={REPORT_TITLES[draft.step - 1]} />
      </div>

      <div className="mt-6 flex-1">
        {draft.step === 1 && <ReportStepWhat draft={draft} onChange={update} errors={errors} />}
        {draft.step === 2 && <ReportStepWhere draft={draft} targets={targets} onChange={update} errors={errors} />}
        {draft.step === 3 && (
          <ReportStepPrivacy
            draft={draft}
            session={session}
            deliveries={deliveries}
            targets={targets}
            onChange={update}
            errors={errors}
          />
        )}
      </div>

      {status === "error" && (
        <p role="alert" className="mt-4 font-semibold text-danger">
          {problem ?? "No pudimos enviar el reporte. Tu borrador sigue guardado: intenta de nuevo."}
        </p>
      )}

      <Button
        className="mt-6"
        block
        onClick={next}
        pending={status === "sending"}
        pendingLabel="Enviando reporte…"
        icon={draft.step === TOTAL ? <Flag aria-hidden className="size-5" /> : <ArrowRight aria-hidden className="size-5" />}
      >
        {draft.step === TOTAL ? "Enviar reporte" : "Siguiente"}
      </Button>
    </div>
  );
}
