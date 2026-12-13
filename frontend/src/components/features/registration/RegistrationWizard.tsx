"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, Store } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Steps } from "@/components/ui/Steps";
import { ApiError } from "@/lib/api/client";
import { readRegistrationDraft, saveRegistrationDraft, type RegistrationDraft } from "@/lib/drafts";
import { saveCitizenSession } from "@/lib/session";
import { EMPTY_IDENTITY, validateIdentity, type IdentityValue } from "../citizen/IdentityFields";
import { RegStepBusiness } from "./RegStepBusiness";
import { RegStepConsent } from "./RegStepConsent";
import { RegStepLoss } from "./RegStepLoss";
import { RegStepPerson } from "./RegStepPerson";
import { RegStepPlace } from "./RegStepPlace";
import { REG_TITLES, validateRegistrationStep, type RegErrors } from "./validation";

const TOTAL = REG_TITLES.length;

/** Vista 1.5 · Registro único del comerciante (persona + unidad productiva), en 5 pasos. */
export function RegistrationWizard() {
  const router = useRouter();
  // Se monta solo en el navegador (ver app/registro/page.tsx): puede leer localStorage al iniciar.
  // El documento y la fecha NO se guardan en el borrador del celular: son datos de la bóveda.
  const [draft, setDraft] = useState<RegistrationDraft>(() => ({ ...readRegistrationDraft(), step: 1 }));
  const [identity, setIdentity] = useState<IdentityValue>(EMPTY_IDENTITY);
  const [consent, setConsent] = useState(false);
  const [errors, setErrors] = useState<RegErrors>({});
  const [status, setStatus] = useState<"idle" | "sending" | "error">("idle");
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => saveRegistrationDraft(draft), [draft]);

  const update = (patch: Partial<RegistrationDraft>) => {
    setDraft((d) => ({ ...d, ...patch }));
    setErrors((current) => {
      const next = { ...current };
      for (const key of Object.keys(patch)) delete next[key as keyof RegErrors];
      return next;
    });
  };
  const goTo = (step: number) => {
    setErrors({});
    setDraft((d) => ({ ...d, step }));
    window.scrollTo({ top: 0 });
  };

  async function next() {
    const found = validateRegistrationStep(draft.step, draft, identity, consent);
    setErrors(found);
    if (Object.keys(found).length) return;
    if (draft.step < TOTAL) return goTo(draft.step + 1);

    const verified = validateIdentity(identity).identity;
    if (!verified || draft.formal === null || !draft.city || !draft.estimatedLoss) return goTo(1);
    setStatus("sending");
    try {
      const { repo } = await import("@/lib/data");
      const { certificate, session } = await repo.register({
        identity: verified,
        fullName: draft.fullName.trim(),
        phone: draft.phone.replace(/\D/g, ""),
        formal: draft.formal,
        businessName: draft.businessName.trim(),
        trade: draft.formal ? undefined : draft.trade,
        modality: draft.formal ? undefined : draft.modality,
        nit: draft.formal ? draft.nit.replace(/[.\s]/g, "") : undefined,
        registryNumber: draft.registryNumber || undefined,
        address: draft.address || undefined,
        city: draft.city,
        comuna: draft.comuna,
        losses: draft.losses,
        estimatedLoss: draft.estimatedLoss,
        origin: draft.fromChat.length ? "chat" : "formulario",
      });
      saveCitizenSession(session);
      saveRegistrationDraft(null);
      router.push(`/constancia/${certificate.folio}`);
    } catch (error) {
      // Los mensajes de la API ya vienen en español (p. ej. «Ya tienes una solicitud abierta…»).
      setProblem(error instanceof ApiError && error.status >= 400 && error.status < 500 ? error.message : null);
      setStatus("error");
    }
  }

  const stepProps = { draft, onChange: update, errors };
  return (
    <div className="flex flex-1 flex-col">
      {draft.step > 1 && (
        <Button variant="quiet" className="-ml-2 self-start" onClick={() => goTo(draft.step - 1)} icon={<ArrowLeft aria-hidden className="size-5" />}>
          Atrás
        </Button>
      )}
      <h1 className="mt-1 font-serif text-2xl font-semibold">Registro de tu negocio</h1>
      <p className="mt-1 text-muted">Una sola vez. Luego puedes pedir apoyos cuando quieras.</p>
      <div className="mt-3">
        <Steps current={draft.step} total={TOTAL} title={REG_TITLES[draft.step - 1]} />
      </div>
      <div className="mt-6 flex-1">
        {draft.step === 1 && <RegStepPerson {...stepProps} identity={identity} onIdentity={(v) => { setIdentity(v); setErrors({}); }} />}
        {draft.step === 2 && <RegStepBusiness {...stepProps} />}
        {draft.step === 3 && <RegStepPlace {...stepProps} />}
        {draft.step === 4 && <RegStepLoss {...stepProps} />}
        {draft.step === 5 && <RegStepConsent draft={draft} consent={consent} onConsent={(v) => { setConsent(v); setErrors({}); }} errors={errors} />}
      </div>
      {status === "error" && <p role="alert" className="mt-4 font-semibold text-danger">{problem ?? "No pudimos registrarte. Tu borrador sigue guardado: intenta de nuevo."}</p>}
      <Button
        className="mt-6"
        block
        onClick={next}
        pending={status === "sending"}
        pendingLabel="Registrando…"
        icon={draft.step === TOTAL ? <Store aria-hidden className="size-5" /> : <ArrowRight aria-hidden className="size-5" />}
      >
        {draft.step === TOTAL ? "Registrarme" : "Siguiente"}
      </Button>
    </div>
  );
}
