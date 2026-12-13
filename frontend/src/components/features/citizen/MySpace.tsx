"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { RotateCw } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { formatDateTime, nowIso } from "@/lib/format";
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
  const [checkedAt, setCheckedAt] = useState<string | null>(null);
  const [refresh, setRefresh] = useState<"idle" | "pending" | "error" | "done">("idle");
  const refreshing = useRef(false);

  useEffect(() => {
    let active = true;
    import("@/lib/data")
      .then(({ repo }) => repo.getSpace(session.token))
      .then((space) => {
        if (!active) return;
        setLoad({ status: "ready", space });
        setCheckedAt(nowIso());
      })
      .catch(() => active && setLoad({ status: "error" }));
    return () => {
      active = false;
    };
  }, [session.token, attempt]);

  /** Vuelve a pedir el estado sin borrar la pantalla; un fallo no esconde lo que ya se ve. */
  const refetch = useCallback(
    async (manual: boolean) => {
      if (refreshing.current) return;
      refreshing.current = true;
      if (manual) setRefresh("pending");
      try {
        const { repo } = await import("@/lib/data");
        const space = await repo.getSpace(session.token);
        setLoad({ status: "ready", space });
        setCheckedAt(nowIso());
        if (manual) setRefresh("done");
      } catch (error) {
        console.error("No se pudo actualizar el estado de Mi espacio", error);
        if (manual) setRefresh("error");
      } finally {
        refreshing.current = false;
      }
    },
    [session.token],
  );

  // Si la entidad decide mientras la persona tiene la página abierta, se ve al volver a la pestaña.
  useEffect(() => {
    const onFocus = () => {
      if (document.visibilityState === "visible") void refetch(false);
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, [refetch]);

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
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p className="text-sm text-muted" aria-live="polite">
          {refresh === "error"
            ? "No pudimos actualizar. Revisa tu señal e intenta de nuevo."
            : checkedAt && <>Última actualización: <span className="tabular">{formatDateTime(checkedAt)}</span>{refresh === "done" && " · al día"}</>}
        </p>
        <Button
          variant="secondary"
          onClick={() => void refetch(true)}
          pending={refresh === "pending"}
          pendingLabel="Actualizando…"
          icon={<RotateCw aria-hidden className="size-5" />}
          className="max-sm:w-full"
        >
          Actualizar estado
        </Button>
      </div>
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
    </div>
  );
}
