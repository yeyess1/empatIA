import Link from "next/link";
import { MessagesSquare } from "lucide-react";
import { CitizenShell } from "@/components/layout/CitizenShell";
import { ClientOnly } from "@/components/ui/ClientOnly";
import { Notice } from "@/components/ui/Notice";
import { ReportWizard } from "./ReportWizard";

export function ReportScreen() {
  return (
    <CitizenShell
      action={
        <Link
          href="/chat/reportar"
          prefetch={false}
          className="inline-flex min-h-touch items-center gap-2 px-2 font-semibold text-primary"
        >
          <MessagesSquare aria-hidden className="size-5" />
          <span>Hablar por chat</span>
        </Link>
      }
    >
      <ClientOnly fallback={<Notice tone="loading" title="Cargando el formulario…" />}>
        <ReportWizard />
      </ClientOnly>
    </CitizenShell>
  );
}
