"use client";

import type { ReactNode } from "react";
import { Search } from "lucide-react";
import { ButtonLink } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { useCitizenSession } from "@/hooks/useCitizenSession";
import type { CitizenSession } from "@/types";

interface SessionGateProps {
  children: (session: CitizenSession) => ReactNode;
  /** Qué hacer si no hay sesión: por defecto, volver a consultar. */
  fallback?: ReactNode;
}

/** Muestra el contenido solo con una sesión de comerciante vigente (15 min). */
export function SessionGate({ children, fallback }: SessionGateProps) {
  const state = useCitizenSession();
  if (state.status === "loading") return <Notice tone="loading" title="Cargando…" />;
  if (state.status === "none") {
    return (
      fallback ?? (
        <Notice
          title="Tu sesión terminó"
          action={
            <ButtonLink href="/" icon={<Search aria-hidden className="size-5" />}>
              Consultar con mi cédula
            </ButtonLink>
          }
        >
          Por seguridad, la sesión dura 15 minutos. Vuelve a escribir tu cédula y la fecha de expedición.
        </Notice>
      )
    );
  }
  return children(state.session);
}
