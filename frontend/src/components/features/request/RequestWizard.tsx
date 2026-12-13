"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, Send } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Steps } from "@/components/ui/Steps";
import { ApiError } from "@/lib/api/client";
import { isValidMobile, readRequestDraft, saveRequestDraft, type RequestDraft } from "@/lib/drafts";
import type { Business, CitizenSession } from "@/types";
import { StepBusiness } from "./StepBusiness";
import { StepContact, type ContactErrors } from "./StepContact";
import { StepWhatHappened, type WhatHappenedErrors } from "./StepWhatHappened";

const TITLES = ["Elige tu negocio", "Qué te pasó", "Contacto y autorización"];
type Errors = WhatHappenedErrors & ContactErrors & { business?: string };

function validate(step: number, draft: RequestDraft, consent: boolean): Errors {
  const e: Errors = {};
  if (step === 1 && !draft.businessFolio) e.business = "Elige el negocio.";
  if (step === 2) {
    if (draft.losses.length === 0) e.losses = "Marca al menos una cosa.";
    if (!draft.supportType) e.supportType = "Elige el apoyo que necesitas.";
    if (draft.story.trim().length < 10) e.story = "Cuéntanos un poco más (al menos 10 letras).";
  }
  if (step === 3) {
    if (!isValidMobile(draft.phone)) e.phone = "Escribe un celular de 10 números que empiece por 3.";
    if (!consent) e.consent = "Para enviar, marca la autorización.";
  }
  return e;
}

/** Vista 1.3 · Solicitar un apoyo en 3 pasos, sobre el borrador compartido con el chat. */
export function RequestWizard({ session, businesses }: { session: CitizenSession; businesses: Business[] }) {
  const router = useRouter();
  // Se monta solo en el navegador (detrás de SessionGate): puede leer localStorage al iniciar.
  const [draft, setDraft] = useState<RequestDraft>(() => {
    const saved = readRequestDraft();
    const known = businesses.some((b) => b.folio === saved.businessFolio);
    const only = businesses.length === 1 ? businesses[0] : undefined;
    return known ? saved : { ...saved, businessFolio: only?.folio, losses: saved.losses.length ? saved.losses : only?.losses ?? [] };
  });
  const [consent, setConsent] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [status, setStatus] = useState<"idle" | "sending" | "error">("idle");
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => saveRequestDraft(draft), [draft]);

  const business = businesses.find((b) => b.folio === draft.businessFolio);
  const update = (patch: Partial<RequestDraft>) => {
    setDraft((d) => ({ ...d, ...patch }));
    // Al corregir un campo, su error desaparece.
    setErrors((current) => {
      const next = { ...current };
      if ("businessFolio" in patch) delete next.business;
      for (const key of ["losses", "supportType", "story", "phone"] as const) if (key in patch) delete next[key];
      return next;
    });
  };
  const changeConsent = (value: boolean) => {
    setConsent(value);
    setErrors((current) => {
      const next = { ...current };
      delete next.consent;
      return next;
    });
  };
  const goTo = (step: number) => {
    setErrors({});
    update({ step });
    window.scrollTo({ top: 0 });
  };

  async function next() {
    const found = validate(draft.step, draft, consent);
    setErrors(found);
    if (Object.keys(found).length) return;
    if (draft.step < 3) return goTo(draft.step + 1);

    setStatus("sending");
    try {
      const { repo } = await import("@/lib/data");
      const certificate = await repo.submitRequest({
        token: session.token,
        businessFolio: draft.businessFolio!,
        losses: draft.losses,
        supportType: draft.supportType!,
        desiredBenefit: draft.desiredBenefit?.trim() || undefined,
        story: draft.story.trim(),
        phone: draft.phone.replace(/\D/g, ""),
        consent: true,
        origin: draft.fromChat.length ? "chat" : "formulario",
      });
      saveRequestDraft(null);
      router.push(`/constancia/${certificate.folio}`);
    } catch (error) {
      // Los mensajes de la API ya vienen en español (p. ej. «Ya tienes una solicitud abierta…»).
      setProblem(error instanceof ApiError && error.status >= 400 && error.status < 500 ? error.message : null);
      setStatus("error");
    }
  }

  return (
    <div className="flex flex-1 flex-col">
      <div className="flex items-center justify-between gap-2">
        {draft.step > 1 ? (
          <Button variant="quiet" className="-ml-2" onClick={() => goTo(draft.step - 1)} icon={<ArrowLeft aria-hidden className="size-5" />}>
            Atrás
          </Button>
        ) : (
          <span />
        )}
      </div>
      <h1 className="mt-1 font-serif text-2xl font-semibold">Solicitar un apoyo</h1>
      <div className="mt-3">
        <Steps current={draft.step} total={3} title={TITLES[draft.step - 1]} />
      </div>

      <div className="mt-6 flex-1">
        {draft.step === 1 && <StepBusiness businesses={businesses} draft={draft} onChange={update} error={errors.business} />}
        {draft.step === 2 && <StepWhatHappened draft={draft} onChange={update} errors={errors} prefilled={Boolean(business?.losses.length)} city={business?.city} comuna={business?.comuna} />}
        {draft.step === 3 && <StepContact draft={draft} business={business} consent={consent} onConsent={changeConsent} onChange={update} errors={errors} />}
      </div>

      {status === "error" && (
        <p role="alert" className="mt-4 font-semibold text-danger">{problem ?? "No pudimos enviar. Tu borrador sigue guardado: intenta de nuevo."}</p>
      )}
      <Button
        className="mt-6"
        block
        onClick={next}
        pending={status === "sending"}
        icon={draft.step === 3 ? <Send aria-hidden className="size-5" /> : <ArrowRight aria-hidden className="size-5" />}
      >
        {draft.step === 3 ? "Enviar solicitud" : "Siguiente"}
      </Button>
    </div>
  );
}
