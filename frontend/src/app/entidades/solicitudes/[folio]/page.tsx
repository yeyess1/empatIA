import type { Metadata } from "next";
import { Suspense } from "react";
import { RequestCaseView } from "@/components/features/cases/RequestCaseView";
import { Notice } from "@/components/ui/Notice";

export const metadata: Metadata = { title: "Ficha de la solicitud" };

// Ficha de un caso de «Necesitan tu atención». Los datos se piden en el navegador con la sesión de la entidad.
export default function CasePage({ params }: PageProps<"/entidades/solicitudes/[folio]">) {
  return (
    <Suspense fallback={<div className="p-6"><Notice tone="loading" title="Abriendo el caso…" /></div>}>
      <CaseByParam params={params} />
    </Suspense>
  );
}

async function CaseByParam({ params }: { params: PageProps<"/entidades/solicitudes/[folio]">["params"] }) {
  const { folio } = await params;
  return <RequestCaseView folio={decodeURIComponent(folio)} />;
}