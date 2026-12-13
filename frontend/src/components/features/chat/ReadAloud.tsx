"use client";

import { Volume2, VolumeX } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { useReadAloud } from "@/hooks/useReadAloud";

/** Interruptor «Leer en voz alta». No se muestra si el navegador no tiene voz. */
export function ReadAloudToggle() {
  const { supported, enabled, setEnabled } = useReadAloud();
  if (!supported) return null;
  return (
    <button
      type="button"
      aria-pressed={enabled}
      onClick={() => setEnabled(!enabled)}
      className={`inline-flex min-h-touch items-center gap-2 self-start rounded-lg border-2 px-4 font-semibold ${
        enabled ? "border-primary bg-primary text-white" : "border-primary bg-surface text-primary"
      }`}
    >
      {enabled ? <Volume2 aria-hidden className="size-5" /> : <VolumeX aria-hidden className="size-5" />}
      <span>Leer en voz alta</span>
      <span className="text-sm font-normal" aria-hidden>
        {enabled ? "· Activado" : "· Apagado"}
      </span>
    </button>
  );
}

/**
 * Paso 0 · «¿Prefieres que te lea en voz alta?». Va antes de la pregunta de personas sordas.
 * `nextText` da el texto que se lee justo después (la siguiente pregunta del Paso 0).
 */
export function VoiceQuestion({ nextText }: { nextText?: () => string }) {
  const { supported, answered, setEnabled } = useReadAloud();
  if (!supported || answered !== false) return null;

  function yes() {
    const next = nextText?.().trim();
    setEnabled(true, `Listo. Te voy a leer los mensajes en voz alta. ${next ?? ""}`);
  }

  return (
    <div className="rounded-xl border border-border bg-surface p-4" role="group" aria-labelledby="paso0-voz">
      <p id="paso0-voz" className="font-semibold">¿Prefieres que te lea en voz alta?</p>
      <p className="mt-1 text-muted">Leemos cada mensaje y las opciones con la voz de tu celular. Puedes apagarlo cuando quieras.</p>
      <div className="mt-4 flex flex-col gap-2">
        <Button variant="secondary" block icon={<Volume2 aria-hidden className="size-5" />} onClick={yes}>
          Sí, léeme en voz alta
        </Button>
        <Button variant="secondary" block onClick={() => setEnabled(false)}>
          No, gracias
        </Button>
      </div>
    </div>
  );
}
