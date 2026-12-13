"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { CircleAlert, Eye, EyeOff, LogIn } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { describedBy, Field, Input } from "@/components/ui/Field";
import { ApiError } from "@/lib/api/client";
import { saveEntitySession } from "@/lib/session";
import type { DemoRole, EntitySession } from "@/types/entity";

const DEMO: { role: DemoRole; label: string }[] = [
  { role: "alcaldia", label: "Alcaldía" },
  { role: "fundacion", label: "Fundación" },
  { role: "control", label: "Ente de control" },
  { role: "admin", label: "Admin" },
];

/** Vista 2.1 · Correo institucional y contraseña, más el acceso de demostración en un clic. */
export function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState<string | null>(null);

  async function enter(action: () => Promise<EntitySession | null>, key: string) {
    setMessage(null);
    setPending(key);
    try {
      const session = await action();
      if (!session) {
        setMessage("El correo o la contraseña no coinciden.");
        return;
      }
      saveEntitySession(session);
      router.push("/entidades/inicio");
    } catch (error) {
      setMessage(error instanceof ApiError ? error.message : "No pudimos iniciar sesión. Intenta de nuevo.");
    } finally {
      setPending(null);
    }
  }

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email) || !password) {
      setMessage("Escribe tu correo institucional y tu contraseña.");
      return;
    }
    void enter(async () => (await import("@/lib/data")).repo.entityLogin(email, password), "form");
  }

  return (
    <div className="flex flex-col gap-5">
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <Field id="correo" label="Correo institucional">
          <Input id="correo" type="email" autoComplete="username" placeholder="ana@fundacionejemplo.org" value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <Field id="clave" label="Contraseña">
          <div className="relative">
            <Input id="clave" type={show ? "text" : "password"} autoComplete="current-password" className="pr-14" value={password} onChange={(e) => setPassword(e.target.value)} aria-describedby={describedBy("clave")} />
            <button type="button" onClick={() => setShow((s) => !s)} className="absolute inset-y-0 right-0 flex min-w-touch items-center justify-center text-muted" aria-label={show ? "Ocultar contraseña" : "Mostrar contraseña"}>
              {show ? <EyeOff aria-hidden className="size-5" /> : <Eye aria-hidden className="size-5" />}
            </button>
          </div>
        </Field>
        <button type="button" onClick={() => setMessage("Te enviaremos un enlace a tu correo. En la demo, usa los accesos de abajo.")} className="min-h-touch self-end text-sm font-semibold text-primary underline underline-offset-4">
          ¿Olvidaste tu contraseña?
        </button>
        {message && (
          <p role="alert" className="flex items-start gap-2 rounded-lg border border-border bg-background p-3 text-sm font-semibold">
            <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-danger" />
            <span>{message}</span>
          </p>
        )}
        <Button type="submit" block pending={pending === "form"} pendingLabel="Ingresando…" icon={<LogIn aria-hidden className="size-5" />}>
          Ingresar
        </Button>
      </form>

      <section aria-labelledby="demo-titulo" className="border-t border-divider pt-4">
        <h2 id="demo-titulo" className="text-sm font-semibold">Acceso de demostración</h2>
        <p className="text-sm text-muted">Entra en un clic con datos de ejemplo.</p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          {DEMO.map(({ role, label }) => (
            <Button key={role} variant="secondary" className="px-3 text-sm" pending={pending === role} pendingLabel="Entrando…" onClick={() => void enter(async () => (await import("@/lib/data")).repo.entityDemoLogin(role), role)}>
              {label}
            </Button>
          ))}
        </div>
      </section>
    </div>
  );
}
