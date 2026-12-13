import { NotebookPen, Store } from "lucide-react";
import { ButtonLink } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import type { CitizenSpace } from "@/types";
import { DeliveryCard } from "./DeliveryCard";

interface SpaceSupportsProps {
  space: CitizenSpace;
  onDispute: (folio: string) => Promise<string>;
  onConfirm: (folio: string) => Promise<void>;
}

/** Pestaña «Mis apoyos»: entregas y solicitudes, o un estado vacío útil. */
export function SpaceSupports({ space, onDispute, onConfirm }: SpaceSupportsProps) {
  const empty = space.deliveries.length === 0 && space.requests.length === 0;
  const registered = space.businesses.length > 0;

  if (empty) {
    return (
      <Notice
        title="Aún no tienes apoyos a tu nombre"
        action={
          <ButtonLink
            href={registered ? "/solicitar" : "/registro"}
            icon={registered ? <NotebookPen aria-hidden className="size-5" /> : <Store aria-hidden className="size-5" />}
          >
            {registered ? "Solicitar un apoyo" : "Registrar mi negocio"}
          </ButtonLink>
        }
      >
        {registered
          ? "Tu negocio ya está registrado. Puedes pedir un apoyo ahora."
          : "Para pedir un apoyo, primero registra tu negocio. Es una sola vez."}
      </Notice>
    );
  }

  // El seguimiento se ve en cada entrega («Ver seguimiento»); las solicitudes sin entrega solo se mencionan.
  if (space.deliveries.length === 0) {
    return (
      <Notice title="Tu solicitud está en revisión">
        Código: <span className="tabular">{space.requests.map((r) => r.folio).join(", ")}</span>. Te avisamos por
        celular cuando la entidad decida.
      </Notice>
    );
  }

  return (
    <ul className="flex flex-col gap-4">
      {space.deliveries.map((delivery) => (
        <li key={delivery.folio}>
          <DeliveryCard delivery={delivery} onDispute={onDispute} onConfirm={onConfirm} />
        </li>
      ))}
    </ul>
  );
}
