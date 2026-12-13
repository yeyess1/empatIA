import { NotebookPen, Store } from "lucide-react";
import { ButtonLink } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import type { CitizenSpace } from "@/types";
import { DeliveryCard } from "./DeliveryCard";
import { RequestCard } from "./RequestCard";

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

  return (
    <ul className="flex flex-col gap-4">
      {space.deliveries.map((delivery) => (
        <li key={delivery.folio}>
          <DeliveryCard delivery={delivery} onDispute={onDispute} onConfirm={onConfirm} />
        </li>
      ))}
      {space.requests.map((request) => (
        <li key={request.folio}>
          <RequestCard request={request} />
        </li>
      ))}
    </ul>
  );
}
