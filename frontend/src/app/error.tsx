"use client";

import { RotateCw } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="mx-auto w-full max-w-md p-6">
      <Notice
        tone="error"
        title="Algo falló al cargar esta pantalla"
        action={
          <Button variant="secondary" onClick={reset} icon={<RotateCw aria-hidden className="size-5" />}>
            Intentar de nuevo
          </Button>
        }
      >
        Puede ser la señal. Lo que llenaste sigue guardado en tu celular.
      </Notice>
    </main>
  );
}
