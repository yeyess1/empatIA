"use client";

import { useState } from "react";
import { Check, Copy, Share2 } from "lucide-react";
import { Button, buttonClasses } from "@/components/ui/Button";

/** «Copiar» el folio y «Compartir» por WhatsApp, para guardarlo o enviárselo a un familiar. */
export function ShareButtons({ folio, message }: { folio: string; message: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(folio);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      window.prompt("Copia tu folio:", folio);
    }
  }

  return (
    <div className="grid grid-cols-2 gap-3">
      <Button variant="secondary" onClick={copy} icon={copied ? <Check aria-hidden className="size-5" /> : <Copy aria-hidden className="size-5" />}>
        {copied ? "Copiado" : "Copiar"}
      </Button>
      <a
        href={`https://wa.me/?text=${encodeURIComponent(message)}`}
        target="_blank"
        rel="noopener noreferrer"
        className={buttonClasses("secondary")}
      >
        <Share2 aria-hidden className="size-5" />
        <span>Compartir</span>
      </a>
      <span aria-live="polite" className="sr-only">{copied ? "Folio copiado" : ""}</span>
    </div>
  );
}
