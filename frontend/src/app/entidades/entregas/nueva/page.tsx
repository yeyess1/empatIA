"use client";

import { DeliveryWizard } from "@/components/features/delivery/DeliveryWizard";
import { EntityPageHeader } from "@/components/features/entity/EntityPageHeader";
import { ButtonLink } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { EntityShell } from "@/components/layout/EntityShell";

// Vista 2.6 · Registro de una entrega individual (escritorio 1440 px primero; se apila en 360 px).
export default function NewDeliveryPage() {
  return (
    <EntityShell>
      {(session) => (
        <>
          <EntityPageHeader session={session} section="Registrar entrega" />
          {session.kind === "entidad" ? (
            <DeliveryWizard />
          ) : (
            <Notice title="Registrar entregas es del equipo operador de una entidad" action={<ButtonLink href="/entidades/inicio" variant="secondary">Volver al inicio</ButtonLink>}>
              Tu cuenta es de {session.role}: puedes consultar, pero no registrar entregas.
            </Notice>
          )}
        </>
      )}
    </EntityShell>
  );
}
