import type { Metadata } from "next";
import { RegistrationWizard } from "@/components/features/registration/RegistrationWizard";
import { CitizenShell } from "@/components/layout/CitizenShell";
import { ClientOnly } from "@/components/ui/ClientOnly";
import { Notice } from "@/components/ui/Notice";

export const metadata: Metadata = { title: "Registro y solicitud de apoyo" };

// Vista 1.5 · Registro del comerciante y su solicitud. El chat queda en el botón flotante del marco.
export default function RegistrationPage() {
  return (
    <CitizenShell>
      <ClientOnly fallback={<Notice tone="loading" title="Cargando el formulario…" />}>
        <RegistrationWizard />
      </ClientOnly>
    </CitizenShell>
  );
}
