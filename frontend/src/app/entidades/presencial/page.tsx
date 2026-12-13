"use client";

import { PresentialView } from "@/components/features/presential/PresentialView";
import { EntityShell } from "@/components/layout/EntityShell";

// Puntos de atención presencial sugeridos para municipios con baja conectividad (encuesta TIC del MinTIC).
export default function PresentialPage() {
  return <EntityShell>{(session) => <PresentialView session={session} />}</EntityShell>;
}
