import type { Metadata } from "next";
import { Suspense } from "react";
import { DuplicateCaseView } from "@/components/features/cases/DuplicateCaseView";
import { Notice } from "@/components/ui/Notice";

export const metadata: Metadata = { title: "Alerta de duplicado" };

// Ficha de un caso de «Necesitan tu atención». Los datos se piden en el navegador con la sesión de la entidad.
export default function CasePage({ params }: PageProps<"/entidades/alertas/[id]">) {
  return (
    <Suspense fallback={<div className="p-6"><Notice tone="loading" title="Abriendo el caso…" /></div>}>
      <CaseByParam params={params} />
    </Suspense>
  );
}

async function CaseByParam({ params }: { params: PageProps<"/entidades/alertas/[id]">["params"] }) {
  const { id } = await params;
  return <DuplicateCaseView id={decodeURIComponent(id)} />;
}