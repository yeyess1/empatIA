"use client";

import { useState } from "react";
import { ArrowRight } from "lucide-react";

/** «¿Tu entidad no está registrada? Regístrala»: la vista 2.2 es Could; aquí se explica el camino. */
export function RegisterEntityLink() {
  const [open, setOpen] = useState(false);
  return (
    <div className="mt-5 border-t border-divider pt-4 text-center text-sm">
      <span>¿Tu entidad no está registrada? </span>
      <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="inline-flex min-h-touch items-center gap-1 font-semibold text-primary underline underline-offset-4">
        Regístrala <ArrowRight aria-hidden className="size-4" />
      </button>
      {open && (
        <p role="status" className="mt-2 rounded-lg bg-background p-3 text-left text-muted">
          El registro de entidades pide NIT, certificado de existencia, responsable de datos y convenio (Ruta A) o
          autorización de cada beneficiario (Ruta B). Nada se activa sin validación humana. Llega en la siguiente entrega.
        </p>
      )}
    </div>
  );
}
