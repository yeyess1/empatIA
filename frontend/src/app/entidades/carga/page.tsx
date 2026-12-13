"use client";

import { BatchUpload } from "@/components/features/batch/BatchUpload";
import { EntityPageHeader } from "@/components/features/entity/EntityPageHeader";
import { EntityShell } from "@/components/layout/EntityShell";

// Vista 2.4 · Carga masiva por CSV o Excel.
export default function BatchPage() {
  return (
    <EntityShell>
      {(session) => (
        <>
          <EntityPageHeader session={session} section="Cargar archivo" />
          <BatchUpload />
        </>
      )}
    </EntityShell>
  );
}
