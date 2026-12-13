"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { MessagesSquare, RotateCw, Store } from "lucide-react";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { CitizenShell } from "@/components/layout/CitizenShell";
import type { Business, CitizenSession } from "@/types";
import { IdentityStep } from "../citizen/IdentityStep";
import { SessionGate } from "../citizen/SessionGate";
import { RequestWizard } from "./RequestWizard";

export function RequestScreen() {
  return (
    <CitizenShell>
      <SessionGate
        fallback={
          <>
            <h1 className="font-serif text-2xl font-semibold">Solicitar un apoyo</h1>
            <p className="mt-2 mb-5 text-muted">Primero confirma quién eres, con los mismos datos de la consulta.</p>
            <IdentityStep
              idPrefix="solicitar"
              notFound={
                <>
                  No encontramos un registro con esos datos. Revisa la fecha o{" "}
                  <Link href="/registro" className="font-semibold text-primary underline">regístrate primero</Link>.
                </>
              }
            />
          </>
        }
      >
        {(session) => <BusinessesLoader session={session} />}
      </SessionGate>
    </CitizenShell>
  );
}

type Load = { status: "loading" } | { status: "error" } | { status: "ready"; businesses: Business[] };

function BusinessesLoader({ session }: { session: CitizenSession }) {
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    import("@/lib/data")
      .then(({ repo }) => repo.getSpace(session.token))
      .then((space) => active && setLoad({ status: "ready", businesses: space.businesses }))
      .catch(() => active && setLoad({ status: "error" }));
    return () => {
      active = false;
    };
  }, [session.token, attempt]);

  if (load.status === "loading") return <Notice tone="loading" title="Buscando tus negocios registrados…" />;
  if (load.status === "error") {
    return (
      <Notice
        tone="error"
        title="No pudimos traer tus datos"
        action={<Button variant="secondary" onClick={() => { setLoad({ status: "loading" }); setAttempt((n) => n + 1); }} icon={<RotateCw aria-hidden className="size-5" />}>Intentar de nuevo</Button>}
      />
    );
  }
  if (load.businesses.length === 0) {
    // Para solicitar hay que estar registrado (07-decisiones · 1).
    return (
      <Notice
        title="Primero registra tu negocio"
        action={
          <div className="flex w-full flex-col gap-3">
            <ButtonLink href="/registro" block icon={<Store aria-hidden className="size-5" />}>Registrarme con el formulario</ButtonLink>
            <ButtonLink href="/chat/pedir" prefetch={false} variant="secondary" block icon={<MessagesSquare aria-hidden className="size-5" />}>Registrarme con el chat</ButtonLink>
          </div>
        }
      >
        Para pedir un apoyo necesitamos saber de tu negocio. Es una sola vez y luego sigues con la solicitud.
      </Notice>
    );
  }
  return <RequestWizard session={session} businesses={load.businesses} />;
}
