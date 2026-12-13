"use client";

import { useCallback, useEffect, useState } from "react";
import { RotateCw } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import type { CitizenSession, CitizenSpace } from "@/types";
import { SpaceSupports } from "./SpaceSupports";
import { ReportList } from "./ReportList";
import { SpaceTabs } from "./SpaceTabs";

type Load = { status: "loading" } | { status: "error" } | { status: "ready"; space: CitizenSpace };

/** Vista 1.2 · contenido de Mi espacio para una sesión activa. */
export function MySpace({ session }: { session: CitizenSession }) {
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [tab, setTab] = useState("apoyos");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    import("@/lib/data")
      .then(({ repo }) => repo.getSpace(session.token))
      .then((space) => active && setLoad({ status: "ready", space }))
      .catch(() => active && setLoad({ status: "error" }));
    return () => {
      active = false;
    };
  }, [session.token, attempt]);

  const retry = () => {
    setLoad({ status: "loading" });
    setAttempt((n) => n + 1);
  };

  const dispute = useCallback(
    async (folio: string) => {
      const { repo } = await import("@/lib/data");
      const certificate = await repo.disputeDelivery(session.token, folio);
      const space = await repo.getSpace(session.token);
      setLoad({ status: "ready", space });
      return certificate.folio;
    },
    [session.token],
  );

  const confirm = useCallback(
    async (folio: string) => {
      const { repo } = await import("@/lib/data");
      await repo.confirmDelivery(session.token, folio);
      setLoad({ status: "ready", space: await repo.getSpace(session.token) });
    },
    [session.token],
  );

  if (load.status === "loading") return <Notice tone="loading" title="Buscando tus apoyos…" />;
  if (load.status === "error") {
    return (
      <Notice
        tone="error"
        title="No pudimos traer tus apoyos"
        action={<Button variant="secondary" onClick={retry} icon={<RotateCw aria-hidden className="size-5" />}>Intentar de nuevo</Button>}
      >
        Puede ser la señal. Intenta otra vez en un momento.
      </Notice>
    );
  }

  const { space } = load;
  return (
    <SpaceTabs
      active={tab}
      onChange={setTab}
      tabs={[
        { id: "apoyos", label: "Mis apoyos" },
        { id: "reportes", label: "Mis reportes", count: space.reports.length || undefined },
      ]}
    >
      {tab === "apoyos" ? <SpaceSupports space={space} onDispute={dispute} onConfirm={confirm} /> : <ReportList reports={space.reports} />}
    </SpaceTabs>
  );
}
