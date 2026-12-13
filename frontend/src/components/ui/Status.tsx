import { Ban, Check, Clock, TriangleAlert } from "lucide-react";
import type { PublicStatus } from "@/types";

type StatusValue = PublicStatus | "en_disputa";

const STATUS: Record<StatusValue, { label: string; Icon: typeof Check; tone: string }> = {
  recibido: { label: "Recibido", Icon: Check, tone: "text-success" },
  en_proceso: { label: "En proceso", Icon: Clock, tone: "text-primary" },
  no_entregado: { label: "No se va a entregar", Icon: Ban, tone: "text-foreground" },
  en_disputa: { label: "En disputa", Icon: TriangleAlert, tone: "text-warning" },
};

/** Estado = ícono + palabra. Nunca depende solo del color. */
export function Status({ value, className = "" }: { value: StatusValue; className?: string }) {
  const { label, Icon, tone } = STATUS[value];
  return (
    <span className={`inline-flex items-center gap-1.5 font-semibold ${tone} ${className}`}>
      <Icon aria-hidden className="size-5 shrink-0" strokeWidth={2.25} />
      <span>{label}</span>
    </span>
  );
}
