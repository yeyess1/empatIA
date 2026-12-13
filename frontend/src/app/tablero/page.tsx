import type { Metadata } from "next";
import { ArrowLeft } from "lucide-react";
import { DashboardView } from "@/components/features/dashboard/DashboardView";
import { CitizenShell } from "@/components/layout/CitizenShell";
import { ButtonLink } from "@/components/ui/Button";

export const metadata: Metadata = {
  title: "Cómo se usan los recursos",
  description: "Tablero público y abierto de los apoyos a comerciantes afectados por el sismo en Pereira, Manizales y Cali.",
};

// Módulo 4 · Tablero público por comuna (Flujo 7). Sin cuenta; nunca muestra nombres ni cédulas.
export default function DashboardPage() {
  return (
    <CitizenShell wide>
      <ButtonLink href="/" variant="secondary" className="mb-4 self-start" icon={<ArrowLeft aria-hidden className="size-5" />}>
        Volver al inicio
      </ButtonLink>
      <p className="text-sm font-semibold uppercase tracking-wide text-muted">Tablero público · datos abiertos · sin cuenta</p>
      <h1 className="mb-4 mt-1 font-serif text-3xl font-semibold sm:text-4xl">Cómo se usan los recursos</h1>
      <DashboardView />
    </CitizenShell>
  );
}
