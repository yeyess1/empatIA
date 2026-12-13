import Link from "next/link";
import { MessagesSquare } from "lucide-react";

export const FAB_CLASSES =
  "fixed right-4 bottom-4 z-30 inline-flex min-h-14 items-center gap-2 rounded-full bg-primary px-5 font-semibold text-white shadow-[0_6px_20px_rgb(31_58_82/0.35)] hover:bg-primary-hover sm:right-6 sm:bottom-6";

/** Botón flotante del chat (abajo a la derecha). El chat se carga solo al tocarlo: sin prefetch. */
export function ChatFab({ href = "/chat/pedir", label = "Chat" }: { href?: string; label?: string }) {
  return (
    <Link href={href} prefetch={false} className={FAB_CLASSES} aria-label={`Abrir el chat de ayuda (${label})`}>
      <MessagesSquare aria-hidden className="size-6" />
      <span>{label}</span>
    </Link>
  );
}
