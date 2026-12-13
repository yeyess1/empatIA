import type { Metadata } from "next";
import { Suspense } from "react";
import { DisputeCaseView } from "@/components/features/cases/DisputeCaseView";
import { Notice } from "@/components/ui/Notice";

export const metadata: Metadata = { title: "Disputa" };

// Ficha de un caso de «Necesitan tu atención». Los datos se piden en el navegador con la sesión de la entidad.
export default function CasePage({ params }: PageProps<"/entidades/disputas/[id]">) {
  return (
    <Suspense fallback={<div className="p-6"><Notice tone="loading" title="Abriendo el caso…" /></div>}>
      <CaseByParam params={params} />
    </Suspense>
  );
}

async function CaseByParam({ params }: { params: PageProps<"/entidades/disputas/[id]">["params"] }) {
  const { id } = await params;
  return <DisputeCaseView id={decodeURIComponent(id)} />;
}