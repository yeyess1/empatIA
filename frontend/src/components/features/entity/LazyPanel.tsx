"use client";

import { useEffect, useState, type ReactNode } from "react";
import { RotateCw } from "lucide-react";
import type { Repository } from "@/lib/data";

type State<T> = { status: "loading" } | { status: "error" } | { status: "ready"; data: T };

interface LazyPanelProps<T> {
  /** Se llama al montar el panel (es decir, al desplegarlo). */
  load: (repo: Repository) => Promise<T>;
  children: (data: T) => ReactNode;
  loadingText?: string;
}

/** Contenido de un desplegable que se pide a los datos solo cuando se abre. */
export function LazyPanel<T>({ load, children, loadingText = "Cargando el detalle…" }: LazyPanelProps<T>) {
  const [state, setState] = useState<State<T>>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    import("@/lib/data")
      .then(({ repo }) => load(repo))
      .then((data) => active && setState({ status: "ready", data }))
      .catch(() => active && setState({ status: "error" }));
    return () => {
      active = false;
    };
    // `load` cambia en cada render del padre: solo se vuelve a pedir al reintentar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);

  if (state.status === "loading") return <p role="status" className="py-2 text-sm text-muted">{loadingText}</p>;
  if (state.status === "error") {
    return (
      <p role="alert" className="flex flex-wrap items-center gap-2 py-2 text-sm font-semibold text-danger">
        No pudimos cargar el detalle.
        <button
          type="button"
          onClick={() => {
            setState({ status: "loading" });
            setAttempt((n) => n + 1);
          }}
          className="inline-flex min-h-touch items-center gap-1 text-primary underline underline-offset-4"
        >
          <RotateCw aria-hidden className="size-4" /> Intentar de nuevo
        </button>
      </p>
    );
  }
  return <>{children(state.data)}</>;
}
