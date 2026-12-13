"use client";

import { isSessionAlive, STORAGE_KEYS } from "@/lib/session";
import type { CitizenSession } from "@/types";
import { useStoredValue } from "./useStoredValue";

export type CitizenSessionState =
  | { status: "loading" }
  | { status: "none" }
  | { status: "active"; session: CitizenSession };

/** Sesión del comerciante (15 min, sessionStorage). */
export function useCitizenSession(): CitizenSessionState {
  const stored = useStoredValue<CitizenSession>(STORAGE_KEYS.citizen);
  if (stored === undefined) return { status: "loading" };
  return isSessionAlive(stored) ? { status: "active", session: stored } : { status: "none" };
}
