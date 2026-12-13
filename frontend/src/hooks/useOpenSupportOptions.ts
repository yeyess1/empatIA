"use client";

import { useEffect, useState } from "react";
import { SUPPORT_OPTIONS } from "@/lib/catalogs";
import type { City } from "@/types";

type Option = (typeof SUPPORT_OPTIONS)[number];

/**
 * Tipos de apoyo que se pueden pedir: solo los que tienen un programa abierto en la ciudad (y comuna).
 * Sin ciudad o si la consulta falla, muestra todos (la API valida de nuevo al enviar).
 */
export function useOpenSupportOptions(city?: City, comuna?: string): { options: Option[]; loading: boolean } {
  const [state, setState] = useState<{ key: string; options: Option[] } | null>(null);
  const key = `${city ?? ""}|${comuna ?? ""}`;

  useEffect(() => {
    if (!city) return;
    let alive = true;
    void (async () => {
      try {
        const { repo } = await import("@/lib/data");
        const open = await repo.getOpenSupportTypes(city, comuna || undefined);
        const options = open ? SUPPORT_OPTIONS.filter((o) => open.includes(o.value)) : SUPPORT_OPTIONS;
        if (alive) setState({ key, options });
      } catch {
        if (alive) setState({ key, options: SUPPORT_OPTIONS });
      }
    })();
    return () => {
      alive = false;
    };
  }, [city, comuna, key]);

  if (!city) return { options: SUPPORT_OPTIONS, loading: false };
  if (state?.key !== key) return { options: [], loading: true };
  return { options: state.options, loading: false };
}
