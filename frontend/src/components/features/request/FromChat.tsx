import { MessageSquareText } from "lucide-react";

/** Marca un campo que llenó el chat (chat y formulario escriben sobre el mismo borrador). */
export function FromChat({ show }: { show: boolean }) {
  if (!show) return null;
  return (
    <span className="ml-2 inline-flex items-center gap-1 rounded-md border border-border bg-background px-1.5 text-sm font-normal text-muted">
      <MessageSquareText aria-hidden className="size-3.5" />
      desde el chat
    </span>
  );
}
