import Link from "next/link";
import type { ReactNode } from "react";
import { ChatFab } from "./ChatFab";

interface CitizenShellProps {
  children: ReactNode;
  /** Acción a la derecha del logo (p. ej. «Salir»). */
  action?: ReactNode;
  /** Columna ancha en escritorio (tablero público); en celular sigue siendo una sola columna. */
  wide?: boolean;
  /** Muestra el botón flotante del chat (por defecto sí). */
  chat?: boolean;
}

/** Marco de las vistas del comerciante: columna angosta (móvil primero), centrada en pantallas grandes. */
export function CitizenShell({ children, action, wide = false, chat = true }: CitizenShellProps) {
  return (
    <div className={`mx-auto flex w-full ${wide ? "max-w-6xl" : "max-w-md"} flex-1 flex-col px-4 sm:px-6 ${chat ? "pb-28" : "pb-10"}`}>
      <header className="flex min-h-16 items-center justify-between gap-3 border-b border-border">
        <Link href="/" className="flex min-h-touch items-center font-serif text-2xl font-semibold text-primary" aria-label="EmpatIA, ir al inicio">
          EmpatIA
        </Link>
        {action}
      </header>
      <main id="contenido" className="flex flex-1 flex-col pt-6">
        {children}
      </main>
      {chat && <ChatFab />}
    </div>
  );
}
