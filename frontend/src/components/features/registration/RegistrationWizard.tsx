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
  const [registered, setRegistered] = useState<{ folio: string; token: string } | null>(null);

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
    if (!verified || draft.formal === null || !draft.city || !draft.estimatedLoss || !draft.supportType) return goTo(1);
    setStatus("sending");
    const origin = draft.fromChat.length ? "chat" : "formulario";
    const phone = draft.phone.replace(/\D/g, "");
    try {
      const { repo } = await import("@/lib/data");
      // 1) Registro (una sola vez: si la solicitud falló, al reintentar no se registra de nuevo).
      let done = registered;
      if (!done) {
        const { certificate, session } = await repo.register({
          identity: verified,
          fullName: draft.fullName.trim(),
          phone,
          formal: draft.formal,
          businessName: draft.businessName.trim(),
          modality: draft.formal ? undefined : draft.modality,
          nit: draft.formal ? draft.nit.replace(/[.\s]/g, "") : undefined,
          registryNumber: draft.registryNumber || undefined,
          address: draft.address || undefined,
          city: draft.city,
          comuna: draft.comuna,
          losses: draft.losses,
          estimatedLoss: draft.estimatedLoss,
          origin,
        });
        saveCitizenSession(session);
        done = { folio: certificate.folio, token: session.token };
        setRegistered(done);
      }
      // 2) Solicitud del apoyo con las observaciones como relato.
      const request = await repo.submitRequest({
        token: done.token,
        businessFolio: done.folio,
        losses: draft.losses,
        supportType: draft.supportType,
        desiredBenefit: draft.desiredBenefit?.trim() || undefined,
        story: draft.notes.trim(),
        phone,
        consent: true,
        origin,
      });
      saveRegistrationDraft(null);
      router.push(`/constancia/${request.folio}`);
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
      <h1 className="mt-1 font-serif text-2xl font-semibold">Registro y solicitud de apoyo</h1>
      <p className="mt-1 text-muted">Registras tu negocio y pides tu apoyo en el mismo formulario.</p>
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
      {status === "error" && (
        <p role="alert" className="mt-4 font-semibold text-danger">
          {registered && <>Tu negocio quedó registrado con el código <span className="tabular">{registered.folio}</span>, pero no pudimos enviar la solicitud. </>}
          {problem ?? (registered ? "Intenta de nuevo." : "No pudimos registrarte. Tu borrador sigue guardado: intenta de nuevo.")}
        </p>
      )}
      <Button
        className="mt-6"
        block
        onClick={next}
        pending={status === "sending"}
        pendingLabel="Enviando…"
        icon={draft.step === TOTAL ? <Store aria-hidden className="size-5" /> : <ArrowRight aria-hidden className="size-5" />}
      >
        {draft.step === TOTAL ? (registered ? "Enviar la solicitud" : "Registrarme y enviar") : "Siguiente"}
      </Button>
    </div>
  );
}
