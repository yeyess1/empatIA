"use client";

import { useId, useState } from "react";
import { ChevronDown, History } from "lucide-react";
import { Timeline } from "@/components/ui/Timeline";
import type { Delivery, TimelineStep } from "@/types";

/** Pasos del proceso de una entrega, del más antiguo al más reciente. */
export function deliveryHistory(delivery: Delivery): TimelineStep[] {
  const steps: TimelineStep[] = [
    { label: "Solicitud aprobada", done: true },
    { label: `Entrega registrada por ${delivery.entity}`, date: delivery.date, done: true },
  ];
  if (delivery.state === "en_disputa") {
    steps.push(
      { label: "Reportaste que no lo recibiste", done: true },
      { label: "La entidad responde (hasta 5 días hábiles)", done: false },
      { label: "Caso cerrado", done: false },
    );
  } else if (delivery.state === "cancelada") {
    steps.push({ label: "Entrega anulada por la entidad", done: true });
  } else {
    steps.push({ label: "Confirmaste que lo recibiste", done: delivery.state === "confirmada" });
  }
  return steps;
}

/** «Ver seguimiento»: despliega la línea de tiempo de la entrega dentro de su tarjeta. */
export function DeliveryHistory({ delivery }: { delivery: Delivery }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  return (
    <div className="mt-3 border-t border-divider pt-2">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((o) => !o)}
        className="flex min-h-touch w-full items-center gap-2 font-semibold text-primary"
      >
        <History aria-hidden className="size-5" />
        <span className="flex-1 text-left">{open ? "Ocultar seguimiento" : "Ver seguimiento"}</span>
        <ChevronDown aria-hidden className={`size-5 transition-transform motion-reduce:transition-none ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div id={panelId}>
          <p className="text-sm text-muted">Historial del proceso de este apoyo:</p>
          <Timeline steps={deliveryHistory(delivery)} />
        </div>
      )}
    </div>
  );
}
