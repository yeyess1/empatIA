"use client";

import { useCallback, useSyncExternalStore } from "react";
import { useStoredValue } from "@/hooks/useStoredValue";
import { saveSessionValue } from "@/lib/session";
import { READ_ALOUD_KEY, speak, speechSupported, stopSpeaking } from "@/lib/voice";

const noSubscribe = () => () => {};

/**
 * Preferencia «Leer en voz alta» de la sesión.
 * `answered` es undefined en el servidor (aún no se sabe), luego true/false.
 */
export function useReadAloud() {
  const stored = useStoredValue<boolean>(READ_ALOUD_KEY);
  const supported = useSyncExternalStore(noSubscribe, speechSupported, () => false);

  const setEnabled = useCallback((value: boolean, confirmation?: string) => {
    saveSessionValue(READ_ALOUD_KEY, value);
    if (value) speak(confirmation ?? "Listo. Te voy a leer los mensajes en voz alta.");
    else stopSpeaking();
  }, []);

  return {
    supported,
    enabled: supported && stored === true,
    answered: stored === undefined ? undefined : stored !== null,
    setEnabled,
  };
}
