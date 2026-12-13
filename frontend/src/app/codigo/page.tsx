import type { Metadata } from "next";
import { FolioForm } from "@/components/features/certificate/FolioForm";
import { CitizenShell } from "@/components/layout/CitizenShell";

export const metadata: Metadata = { title: "Tengo un código" };

// «Tengo un código de solicitud»: funciona sin cédula (spec 1.1).
export default function FolioPage() {
  return (
    <CitizenShell>
      <h1 className="font-serif text-2xl font-semibold">Tengo un código</h1>
      <p className="mt-2 mb-5 text-muted">Escribe el folio de tu solicitud, registro o reporte. No necesitas tu cédula.</p>
      <FolioForm />
    </CitizenShell>
  );
}
