"use client";

import { InboxView } from "@/components/features/entity/InboxView";
import { EntityShell } from "@/components/layout/EntityShell";

// Vista 2.5 · Bandeja de solicitudes (escritorio primero). Cada fila abre /entidades/solicitudes/[folio].
export default function InboxPage() {
  return <EntityShell>{(session) => <InboxView session={session} />}</EntityShell>;
}
