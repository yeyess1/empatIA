import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/ui/Logo";
import { BackButton } from "./BackButton";
import { ChatFab } from "./ChatFab";
import { SiteNav } from "./SiteNav";

interface CitizenShellProps {
  children: ReactNode;
  /** Acción propia de la vista (p. ej. «Salir»): va a la derecha, en la fila de «Volver». */
  action?: ReactNode;
  /** Columna ancha en escritorio (tablero público); en celular sigue siendo una sola columna. */
  wide?: boolean;
  /** Muestra el botón flotante del chat (por defecto sí). */
  chat?: boolean;
  /** «← Volver» arriba (todas las vistas menos el inicio). */
  back?: boolean;
}

/** Marco de las vistas del comerciante: columna angosta (móvil primero), centrada en pantallas grandes. */
export function CitizenShell({ children, action, wide = false, chat = true, back = true }: CitizenShellProps) {
  return (
    <div className={`mx-auto flex w-full ${wide ? "max-w-6xl" : "max-w-md"} flex-1 flex-col px-4 sm:px-6 ${chat ? "pb-28" : "pb-10"}`}>
      <header className="relative flex min-h-16 items-center justify-between gap-2 border-b border-border">
        <Link href="/" className="flex min-h-touch shrink-0 items-center" aria-label="EmpatIA, ir al inicio">
          <Logo size={40} priority className="max-sm:!h-[34px] sm:!h-12" />
        </Link>
        <SiteNav />
      </header>
      {(back || action) && (
        <div className="flex min-h-touch items-center justify-between gap-2 pt-2">
          {back ? <BackButton /> : <span />}
          {action}
        </div>
      )}
      <main id="contenido" className={`flex flex-1 flex-col ${back || action ? "pt-3" : "pt-6"}`}>
        {children}
      </main>
      {chat && <ChatFab />}
    </div>
  );
}
