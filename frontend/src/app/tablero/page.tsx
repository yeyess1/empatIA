import type { Metadata } from "next";
import { ArrowLeft } from "lucide-react";
import { CitizenShell } from "@/components/layout/CitizenShell";
import { ButtonLink } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";

export const metadata: Metadata = { title: "Cómo se usan los recursos" };

// Módulo 4 (tablero público por comuna): fuera del alcance de esta entrega.
// Esta página evita un enlace muerto y explica qué vendrá.
export default function DashboardPlaceholder() {
  return (
    <CitizenShell>
      <h1 className="font-serif text-3xl font-semibold">Cómo se usan los recursos</h1>
      <div className="mt-5">
        <Notice title="El tablero público está en construcción">
          Aquí verás, por comuna, cuántas personas recibieron apoyo, cuánto dinero se entregó y cuántos duplicados se
          evitaron. Nunca se muestran nombres ni cédulas.
        </Notice>
      </div>
      <ButtonLink href="/" variant="quiet" className="mt-4 self-start" icon={<ArrowLeft aria-hidden className="size-5" />}>
        Volver al inicio
      </ButtonLink>
    </CitizenShell>
  );
}
