"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { ArrowLeft, RotateCw } from "lucide-react";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { EntityShell } from "@/components/layout/EntityShell";
import { CASE_UPDATED_EVENT } from "@/components/features/entity/AssistantCards";
import type { Repository } from "@/lib/data";

type State<T> = { status: "loading" } | { status: "error" } | { status: "missing" } | { status: "ready"; data: T };

interface CaseLoaderProps<T> {
  section: string; // «Solicitudes», «Disputas»…
  /** A dónde vuelve el enlace de arriba (por defecto, Inicio). */
  back?: { href: string; label: string };
  load: (repo: Repository) => Promise<T | null>;
  children: (data: T, reload: () => void) => ReactNode;
}

/** Marco de una ficha de caso de la entidad: volver, carga, error con reintento y «no encontrado». */
const HOME = { href: "/entidades/inicio", label: "Volver a Inicio" };

export function CaseLoader<T>({ section, back = HOME, load, children }: CaseLoaderProps<T>) {
  return (
    <EntityShell>
      {() => (
        <>
          <Link href={back.href} className="-ml-2 inline-flex min-h-touch items-center gap-2 px-2 font-semibold text-primary">
            <ArrowLeft aria-hidden className="size-5" />
            <span>{back.label}</span>
          </Link>
          <p className="tabular mt-2 text-xs tracking-widest text-muted uppercase">{section} / Entidades</p>
          <CaseBody load={load}>{children}</CaseBody>
        </>
      )}
    </EntityShell>
  );
}

function CaseBody<T>({ load, children }: Pick<CaseLoaderProps<T>, "load" | "children">) {
  const [state, setState] = useState<State<T>>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    import("@/lib/data")
      .then(({ repo }) => load(repo))
      .then((data) => active && setState(data === null ? { status: "missing" } : { status: "ready", data }))
      .catch(() => active && setState({ status: "error" }));
    return () => {
      active = false;
    };
    // `load` cambia en cada render: solo se vuelve a pedir al reintentar o recargar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);

  const reload = () => setAttempt((n) => n + 1);

  // Si el caso se decide desde el asistente, la ficha abierta se vuelve a pedir.
  useEffect(() => {
    const onUpdated = () => setAttempt((n) => n + 1);
    window.addEventListener(CASE_UPDATED_EVENT, onUpdated);
    return () => window.removeEventListener(CASE_UPDATED_EVENT, onUpdated);
  }, []);

  if (state.status === "loading") return <div className="mt-4"><Notice tone="loading" title="Abriendo el caso…" /></div>;
  if (state.status === "missing") {
    return (
      <div className="mt-4">
        <Notice title="No encontramos este caso" action={<ButtonLink href="/entidades/inicio" variant="secondary">Volver a Inicio</ButtonLink>}>
          Puede que ya se haya resuelto o que no sea de tu entidad.
        </Notice>
      </div>
    );
  }
  if (state.status === "error") {
    return (
      <div className="mt-4">
        <Notice
          tone="error"
          title="No pudimos abrir el caso"
          action={<Button variant="secondary" onClick={() => { setState({ status: "loading" }); reload(); }} icon={<RotateCw aria-hidden className="size-5" />}>Intentar de nuevo</Button>}
        />
      </div>
    );
  }
  return <>{children(state.data, reload)}</>;
}

/** Fila etiqueta–valor de una ficha. */
export function CaseRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 py-2 sm:flex-row sm:gap-4">
      <dt className="text-sm text-muted sm:w-44 sm:shrink-0">{label}</dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </div>
  );
}
