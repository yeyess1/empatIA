"use client";

import { useState } from "react";
import { Check, Copy, Share2 } from "lucide-react";
import { Button } from "@/components/ui/Button";

interface ShareButtonsProps {
  folio: string;
  /** id del contenedor de la constancia que se captura como imagen. */
  targetId: string;
  /** Título al compartir («Constancia de solicitud»). */
  title: string;
}

/** Captura la constancia como PNG (html-to-image se descarga solo al tocar «Compartir»). */
async function captureCertificate(targetId: string, folio: string): Promise<File> {
  const node = document.getElementById(targetId);
  if (!node) throw new Error("No encontramos la constancia en la página.");
  const { toBlob } = await import("html-to-image");
  await document.fonts?.ready; // la Plex Mono del folio tiene que estar cargada antes de la foto
  const blob = await toBlob(node, {
    pixelRatio: Math.min(window.devicePixelRatio || 1, 3),
    backgroundColor: "#f6f4ee",
    cacheBust: true,
  });
  if (!blob) throw new Error("No pudimos crear la imagen.");
  return new File([blob], `constancia-${folio}.png`, { type: "image/png" });
}

function download(file: File) {
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** «Copiar» el folio y «Compartir» la constancia como imagen (celular) o descargarla (escritorio). */
export function ShareButtons({ folio, targetId, title }: ShareButtonsProps) {
  const [copied, setCopied] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [notice, setNotice] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  async function copy() {
    try {
      await navigator.clipboard.writeText(folio);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      window.prompt("Copia tu folio:", folio);
    }
  }

  async function share() {
    setSharing(true);
    setNotice(null);
    try {
      const file = await captureCertificate(targetId, folio);
      if (navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title });
          setNotice({ tone: "ok", text: "Constancia compartida como imagen." });
        } catch (error) {
          // La persona cerró el menú de compartir: no es un error.
          if (!(error instanceof DOMException && error.name === "AbortError")) throw error;
        }
      } else {
        download(file);
        setNotice({ tone: "ok", text: "Constancia descargada como imagen para compartir." });
      }
    } catch (error) {
      console.error("No se pudo compartir la constancia", error);
      setNotice({ tone: "error", text: "No pudimos crear la imagen. Copia el folio y compártelo." });
    } finally {
      setSharing(false);
    }
  }

  return (
    <div>
      <div className="grid grid-cols-2 gap-3">
        <Button variant="secondary" onClick={copy} icon={copied ? <Check aria-hidden className="size-5" /> : <Copy aria-hidden className="size-5" />}>
          {copied ? "Copiado" : "Copiar"}
        </Button>
        <Button variant="secondary" onClick={share} pending={sharing} pendingLabel="Creando imagen…" icon={<Share2 aria-hidden className="size-5" />}>
          Compartir
        </Button>
      </div>
      <p aria-live="polite" className={`mt-2 min-h-5 text-sm ${notice?.tone === "error" ? "font-semibold text-danger" : "text-success"}`}>
        {copied ? "Folio copiado." : notice?.text}
      </p>
    </div>
  );
}
