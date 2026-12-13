"use client";

import { AlertsView } from "@/components/features/entity/AlertsView";
import { EntityShell } from "@/components/layout/EntityShell";

// Vista 2.7 · Alertas: disputas «No lo recibí» (5 días hábiles), posibles duplicados y avisos de reportes.
export default function AlertsPage() {
  return <EntityShell>{(session) => <AlertsView session={session} />}</EntityShell>;
}
