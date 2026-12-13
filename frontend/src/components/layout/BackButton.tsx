"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { ArrowLeft } from "lucide-react";

// Pila de rutas visitadas en esta pestaña sin recargar. Si la ruta nueva es la penúltima, fue un «atrás»
// (botón Volver o el del navegador) y se saca; si no, se agrega. Con una ruta anterior en la pila,
// «Volver» regresa en el historial; si la persona entró directo (enlace compartido, recarga), va al respaldo.
const stack: string[] = [];

function track(pathname: string) {
  if (stack[stack.length - 1] === pathname) return;
  if (stack[stack.length - 2] === pathname) stack.pop();
  else stack.push(pathname);
}

/** Registra cada vista (va en el layout raíz) para que «Volver» sepa si hay a dónde regresar. */
export function NavigationTracker() {
  const pathname = usePathname();
  useEffect(() => track(pathname), [pathname]);
  return null;
}

/** «← Volver» de todas las vistas secundarias: router.back() con respaldo a `fallback` sin historial. */
export function BackButton({ fallback = "/", className = "" }: { fallback?: string; className?: string }) {
  const router = useRouter();

  const goBack = () => {
    if (stack.length > 1) router.back();
    else router.push(fallback);
  };

  return (
    <button
      type="button"
      onClick={goBack}
      className={`-ml-2 inline-flex min-h-touch items-center gap-2 rounded-lg px-2 font-semibold text-primary underline-offset-4 hover:underline ${className}`}
    >
      <ArrowLeft aria-hidden className="size-5" />
      <span>Volver</span>
    </button>
  );
}
