import type { Metadata } from "next";
import { Suspense } from "react";
import { CertificateScreen } from "@/components/features/certificate/CertificateScreen";
import { CitizenShell } from "@/components/layout/CitizenShell";
import { Notice } from "@/components/ui/Notice";

export const metadata: Metadata = { title: "Constancia" };

// Vista 1.4 · Constancia de solicitud (sirve también para registro y reporte).
export default function CertificatePage({ params }: PageProps<"/constancia/[folio]">) {
  return (
    <CitizenShell>
      <Suspense fallback={<Notice tone="loading" title="Buscando la constancia…" />}>
        <CertificateByFolio params={params} />
      </Suspense>
    </CitizenShell>
  );
}

async function CertificateByFolio({ params }: { params: PageProps<"/constancia/[folio]">["params"] }) {
  const { folio } = await params;
  return <CertificateScreen folio={decodeURIComponent(folio).toUpperCase()} />;
}
