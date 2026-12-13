"use client";

import { useState, type ReactNode } from "react";
import { ArrowRight, CircleAlert, Lock } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { saveCitizenSession } from "@/lib/session";
import { EMPTY_IDENTITY, IdentityFields, validateIdentity, type IdentityErrors, type IdentityValue } from "./IdentityFields";

interface IdentityStepProps {
  idPrefix: string;
  /** Qué mostrar cuando los datos no coinciden (mismo mensaje exista o no la cédula). */
  notFound: ReactNode;
  submitLabel?: string;
}

/**
 * Antes de solicitar se piden la cédula y la fecha de expedición, con los mismos campos de la consulta.
 * Al verificarse, guarda la sesión: el componente padre (SessionGate) sigue solo.
 */
export function IdentityStep({ idPrefix, notFound, submitLabel = "Continuar" }: IdentityStepProps) {
  const [value, setValue] = useState<IdentityValue>(EMPTY_IDENTITY);
  const [errors, setErrors] = useState<IdentityErrors>({});
  const [result, setResult] = useState<"idle" | "not-found" | "error">("idle");
  const [pending, setPending] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const { errors: found, identity } = validateIdentity(value);
    setErrors(found);
    setResult("idle");
    if (!identity) return;
    setPending(true);
    try {
      const { repo } = await import("@/lib/data");
      const consult = await repo.consult(identity);
      if (consult) saveCitizenSession(consult.session);
      else setResult("not-found");
    } catch {
      setResult("error");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
      <IdentityFields idPrefix={idPrefix} value={value} onChange={setValue} errors={errors} />
      {result !== "idle" && (
        <div role="alert" className="flex items-start gap-2 rounded-lg border border-border bg-surface p-3">
          <CircleAlert aria-hidden className="mt-0.5 size-5 shrink-0 text-danger" />
          <div>{result === "error" ? "No pudimos verificar ahora. Revisa tu señal e intenta de nuevo." : notFound}</div>
        </div>
      )}
      <Button type="submit" block pending={pending} pendingLabel="Verificando…" icon={<ArrowRight aria-hidden className="size-5" />}>
        {submitLabel}
      </Button>
      <p className="flex items-center justify-center gap-2 text-sm text-muted">
        <Lock aria-hidden className="size-4" />
        <span>Tu cédula va directo al servidor, protegida.</span>
      </p>
    </form>
  );
}
