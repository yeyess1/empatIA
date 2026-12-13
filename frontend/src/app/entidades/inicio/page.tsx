"use client";

import { EntityHomeView } from "@/components/features/entity/EntityHomeView";
import { EntityShell } from "@/components/layout/EntityShell";

// Vista 2.3 · Inicio de la entidad (escritorio primero; en móvil el menú se despliega).
export default function EntityHomePage() {
  return <EntityShell>{(session) => <EntityHomeView session={session} />}</EntityShell>;
}
