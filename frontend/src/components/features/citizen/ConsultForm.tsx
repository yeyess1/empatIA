"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { CircleAlert, Lock, Search } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { saveCitizenSession } from "@/lib/session";
import {
  EMPTY_IDENTITY,
  IdentityFields,
  validateIdentity,
  type IdentityErrors,
  type IdentityValue,
} from "./IdentityFields";

const NOT_FOUND = "No encontramos apoyos registrados con esos datos.";

/** Datos de María (03-flujos-demo.md · Flujo 1), para que el jurado pruebe en un clic. */
const DEMO_MARIA: IdentityValue = {
  docType: "CC",
  number: "1088000101",
  holderNumber: "",
  date: { day: "14", month: "3", year: "2005" },
};

export function ConsultForm() {
  const router = useRouter();
  const [value, setValue] = useState<IdentityValue>(EMPTY_IDENTITY);
  const [errors, setErrors] = useState<IdentityErrors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage(null);
    const { errors: found, identity } = validateIdentity(value);
    setErrors(found);
    if (!identity) return;

    setPending(true);
    try {
      // La capa de datos se carga solo al consultar: no pesa en la primera pantalla.
      const { repo } = await import("@/lib/data");
      const result = await repo.consult(identity);
      if (!result) {
        setMessage(NOT_FOUND);
        return;
      }
      saveCitizenSession(result.session);
      router.push("/mi-espacio");
    } catch {
      setMessage("No pudimos consultar ahora. Revisa tu señal e intenta de nuevo.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5" aria-label="Consultar mis apoyos">
      <IdentityFields idPrefix="consulta" value={value} onChange={setValue} errors={errors} />

      {message && (
        <p role="alert" className="flex items-start gap-2 rounded-lg border border-border bg-background p-3 font-semibold">
          <CircleAlert aria-hidden className="mt-0.5 size-5 shrink-0 text-danger" />
          <span>{message}</span>
        </p>
      )}

      <Button type="submit" block pending={pending} pendingLabel="Consultando…" icon={<Search aria-hidden className="size-5" />}>
        Consultar
      </Button>

      <p className="flex items-center justify-center gap-2 text-sm text-muted">
        <Lock aria-hidden className="size-4" />
        <span>Tus datos están protegidos.</span>
      </p>

      <button
        type="button"
        onClick={() => {
          setValue(DEMO_MARIA);
          setErrors({});
          setMessage(null);
        }}
        className="min-h-touch rounded-lg border border-dashed border-field px-3 text-sm font-semibold text-primary"
      >
        Probar con datos de ejemplo (María)
      </button>
    </form>
  );
}
