"use client";

import { useState } from "react";
import { ChevronDown, ChevronUp, Flag, MessagesSquare, NotebookPen } from "lucide-react";
import { ButtonLink } from "@/components/ui/Button";

const icon = "size-5 shrink-0";

/** En el inicio, al tocar «Reportar algo irregular» muestra los dos botones: formulario o chat. */
export function ReportChoiceLink() {
  const [open, setOpen] = useState(false);

  return (
    <div className="border-b border-divider last:border-b-0">
      <button
        type="button"
        aria-expanded={open}
        aria-controls="opciones-reportar"
        onClick={() => setOpen((current) => !current)}
        className="flex min-h-touch w-full items-center justify-between gap-3 text-left font-semibold text-primary underline-offset-4 hover:underline"
      >
        <span className="flex items-center gap-3">
          <Flag aria-hidden className={icon} />
          <span>Reportar algo irregular</span>
        </span>
        {open ? <ChevronUp aria-hidden className={icon} /> : <ChevronDown aria-hidden className={icon} />}
      </button>

      {open && (
        <div id="opciones-reportar" className="pb-4 pt-1">
          <p className="text-sm text-muted">Elige cómo quieres reportar. Puedes cambiar de camino cuando quieras.</p>
          <div className="mt-3 flex flex-col gap-3">
            <ButtonLink href="/reportar" variant="secondary" block icon={<NotebookPen aria-hidden className={icon} />}>
              Llenar el formulario
            </ButtonLink>
            {/* El chat se carga solo si se toca: sin prefetch para no gastar datos. */}
            <ButtonLink
              href="/chat/reportar"
              prefetch={false}
              variant="secondary"
              block
              icon={<MessagesSquare aria-hidden className={icon} />}
            >
              Hablar por chat
            </ButtonLink>
          </div>
        </div>
      )}
    </div>
  );
}
