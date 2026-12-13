"use client";

import { useMemo, useSyncExternalStore } from "react";
import { subscribeStorage } from "@/lib/session";

type Area = "session" | "local";

function readRaw(area: Area, key: string): string | null {
  try {
    const storage = area === "session" ? window.sessionStorage : window.localStorage;
    return storage.getItem(key);
  } catch {
    return null;
  }
}

/**
 * Lee un valor JSON de sessionStorage o localStorage sin romper la hidratación:
 * en el servidor devuelve `undefined` (aún no se sabe) y en el navegador el valor o `null`.
 */
export function useStoredValue<T>(key: string, area: Area = "session"): T | null | undefined {
  const raw = useSyncExternalStore(
    subscribeStorage,
    () => readRaw(area, key),
    () => undefined,
  );
  return useMemo(() => {
    if (raw === undefined) return undefined;
    if (raw === null) return null;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  }, [raw]);
}
