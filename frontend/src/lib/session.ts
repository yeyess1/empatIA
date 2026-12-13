// Sesiones guardadas en el navegador. La del comerciante dura 15 minutos (spec 1.1)
// y vive en sessionStorage: se borra al cerrar la pestaña.

import type { CitizenSession } from "@/types";
import type { EntitySession } from "@/types/entity";

export const STORAGE_KEYS = {
  citizen: "empatia.sesion",
  entity: "empatia.entidad",
  deafAnswer: "empatia.paso0", // dato sensible: SOLO sessionStorage, nunca al servidor ni al modelo
  requestDraft: "empatia.borrador.solicitud",
  registrationDraft: "empatia.borrador.registro",
  reportDraft: "empatia.borrador.reporte",
  disputedDelivery: "empatia.reporte.entrega", // entrega desde la que se abrió el chat de reporte
  disputedReport: "empatia.reporte.folio", // reporte que creó «No lo recibí»; el chat lo completa
} as const;

const listeners = new Set<() => void>();

/** Avisa a los hooks que leen sessionStorage/localStorage que algo cambió en esta pestaña. */
export function notifyStorage(): void {
  listeners.forEach((listener) => listener());
}

export function subscribeStorage(listener: () => void): () => void {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

function write(storage: Storage, key: string, value: unknown): void {
  try {
    if (value === null) storage.removeItem(key);
    else storage.setItem(key, JSON.stringify(value));
  } catch {
    // Almacenamiento lleno o bloqueado: la demo sigue sin persistir.
  }
  notifyStorage();
}

export function saveCitizenSession(session: CitizenSession | null): void {
  write(window.sessionStorage, STORAGE_KEYS.citizen, session);
}

export function saveEntitySession(session: EntitySession | null): void {
  write(window.sessionStorage, STORAGE_KEYS.entity, session);
}

export function saveSessionValue(key: string, value: unknown): void {
  write(window.sessionStorage, key, value);
}

export function saveLocalValue(key: string, value: unknown): void {
  write(window.localStorage, key, value);
}

export function isSessionAlive(session: CitizenSession | null): session is CitizenSession {
  return Boolean(session && session.expiresAt > Date.now());
}
