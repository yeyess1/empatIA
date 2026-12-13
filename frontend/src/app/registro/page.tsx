import type { Metadata } from "next";
import Link from "next/link";
import { MessagesSquare } from "lucide-react";
import { RegistrationWizard } from "@/components/features/registration/RegistrationWizard";
import { CitizenShell } from "@/components/layout/CitizenShell";
import { ClientOnly } from "@/components/ui/ClientOnly";
import { Notice } from "@/components/ui/Notice";

export const metadata: Metadata = { title: "Registro de tu negocio" };

// Vista 1.5 · Registro del comerciante. Lo llena el comerciante o un gestor en campo: los campos son los mismos.
export default function RegistrationPage() {
  return (
    <CitizenShell
      action={
        <Link href="/chat/pedir" prefetch={false} className="inline-flex min-h-touch items-center gap-2 px-2 font-semibold text-primary">
          <MessagesSquare aria-hidden className="size-5" />
          <span>Que me guíen</span>
        </Link>
      }
    >
      <ClientOnly fallback={<Notice tone="loading" title="Cargando el formulario…" />}>
        <RegistrationWizard />
      </ClientOnly>
    </CitizenShell>
  );
}
