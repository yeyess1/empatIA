"use client";

import { useState } from "react";
import { ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { saveSessionValue, STORAGE_KEYS } from "@/lib/session";

// App oficial «Centro de Relevo» (MinTIC + Fenascol, operada por DeafCom) en Google Play. EmpatIA es mobile first.
const RELAY_URL =
  process.env.NEXT_PUBLIC_URL_CENTRO_RELEVO ?? "https://play.google.com/store/apps/details?id=co.deafcom.app";
// Opción sin instalar la app: página del Centro de Relevo en MinTIC (explica el registro por WhatsApp).
const RELAY_INFO_URL =
  process.env.NEXT_PUBLIC_URL_CENTRO_RELEVO_INFO ??
  "https://mintic.gov.co/portal/inicio/Sala-de-prensa/183061:Mas-de-57-000-personas-con-discapacidad-auditiva-han-logrado-comunicarse-gracias-al-Centro-de-Relevo";

/**
 * Paso 0 · «¿Eres una persona sorda?». Texto fijo pintado por el frontend, sin llamar al modelo.
 * Es un dato de salud (sensible): la respuesta queda SOLO en sessionStorage.
 */
export function DeafQuestion({ onContinue }: { onContinue: () => void }) {
  const [deaf, setDeaf] = useState(false);

  function answer(value: "si" | "no") {
    saveSessionValue(STORAGE_KEYS.deafAnswer, value);
    if (value === "no") onContinue();
    else setDeaf(true);
  }

  if (deaf) {
    return (
      <div className="rounded-xl border border-border bg-surface p-4">
        <p>Puedes hablar con nosotros en lengua de señas (LSC).</p>
        <p className="mt-1">Un intérprete te ayuda gratis con la app Centro de Relevo.</p>
        <a
          href={RELAY_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-4 flex min-h-touch items-center justify-center gap-2 rounded-lg bg-primary px-5 font-semibold text-white hover:bg-primary-hover"
        >
          <span>Abrir Centro de Relevo en Play Store</span>
          <ExternalLink aria-hidden className="size-5" />
          <span className="sr-only">(se abre en otra pestaña)</span>
        </a>
        <a
          href={RELAY_INFO_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-2 flex min-h-touch items-center justify-center gap-2 rounded-lg border-2 border-primary bg-surface px-5 font-semibold text-primary hover:bg-divider"
        >
          <span>No quiero instalar la app: ver en MinTIC</span>
          <ExternalLink aria-hidden className="size-5" />
          <span className="sr-only">(se abre en otra pestaña)</span>
        </a>
        <button type="button" onClick={onContinue} className="mt-2 min-h-touch w-full font-semibold text-primary underline underline-offset-4">
          Prefiero seguir escribiendo
        </button>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-border bg-surface p-4">
      <p className="font-semibold">Antes de empezar: ¿eres una persona sorda?</p>
      <p className="mt-1 text-muted">Te preguntamos para ofrecerte intérprete de lengua de señas gratis.</p>
      <div className="mt-4 flex flex-col gap-2">
        <Button variant="secondary" block onClick={() => answer("si")}>Sí, soy sorda o sordo</Button>
        <Button variant="secondary" block onClick={() => answer("no")}>No</Button>
      </div>
    </div>
  );
}
