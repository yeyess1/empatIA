import type { Metadata } from "next";
import { ArrowLeft } from "lucide-react";
import { DashboardView } from "@/components/features/dashboard/DashboardView";
import { CitizenShell } from "@/components/layout/CitizenShell";
import { ButtonLink } from "@/components/ui/Button";

export const metadata: Metadata = { title: "Cómo se usan los recursos" };

// Módulo 4 · Tablero público por comuna (Flujo 7). Sin cuenta; nunca muestra nombres ni cédulas.
export default function DashboardPage() {
  return (
    <CitizenShell>
      <h1 className="mb-4 font-serif text-3xl font-semibold">Cómo se usan los recursos</h1>
      <DashboardView />
      <ButtonLink href="/" variant="quiet" className="mt-6 self-start" icon={<ArrowLeft aria-hidden className="size-5" />}>
        Volver al inicio
      </ButtonLink>
    </CitizenShell>
  );
}
