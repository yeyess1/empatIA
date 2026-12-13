import { Flag, MessageSquarePlus } from "lucide-react";
import { ButtonLink } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { Receipt } from "@/components/ui/Receipt";
import { Timeline } from "@/components/ui/Timeline";
import { formatDate } from "@/lib/format";
import type { Report, ReportStage } from "@/types";

const STAGES: ReportStage[] = ["recibido", "en_revision", "remitido", "cerrado"];

function stageLabel(stage: ReportStage, sentTo?: string): string {
  if (stage === "recibido") return "Recibido";
  if (stage === "en_revision") return "En revisión";
  if (stage === "remitido") return `Remitido a ${sentTo ?? "la autoridad competente"}`;
  return "Cerrado";
}

/** Pestaña «Mis reportes»: solo se ve la etapa. Los anónimos se consultan con su código. */
export function ReportList({ reports }: { reports: Report[] }) {
  if (reports.length === 0) {
    return (
      <Notice
        title="No has hecho reportes"
        action={
          <ButtonLink href="/chat/reportar" prefetch={false} variant="secondary" icon={<Flag aria-hidden className="size-5" />}>
            Reportar algo irregular
          </ButtonLink>
        }
      >
        Si algo no está bien con un apoyo, cuéntanos. Puedes hacerlo sin dar tu nombre.
      </Notice>
    );
  }

  return (
    <ul className="flex flex-col gap-4">
      {reports.map((report) => {
        const current = STAGES.indexOf(report.stage);
        return (
          <li key={report.folio}>
            <Receipt folio={report.folio}>
              <h3 className="text-lg font-semibold">{report.kind}</h3>
              <p className="tabular text-sm text-muted">{formatDate(report.createdAt)}</p>
              <Timeline
                steps={STAGES.map((stage, i) => ({
                  label: stageLabel(stage, report.sentTo),
                  done: i <= current,
                }))}
              />
              <ButtonLink href="/chat/reportar" prefetch={false} variant="quiet" className="mt-2" icon={<MessageSquarePlus aria-hidden className="size-5" />}>
                Agregar información
              </ButtonLink>
            </Receipt>
          </li>
        );
      })}
    </ul>
  );
}
