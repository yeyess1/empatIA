// Estado de la demo en el navegador: lo que la persona crea (registros, solicitudes,
// reportes) sobrevive a recargar la página. Solo lo usa el repositorio mock.

import type { Business, Certificate, Report, SupportRequest } from "@/types";

interface PersonChanges {
  issueDate?: string; // personas nuevas que se registraron en la demo
  businesses: Business[];
  requests: SupportRequest[];
  reports: Report[];
  disputed: string[]; // folios de entregas en disputa
  confirmed?: string[]; // folios de entregas confirmadas («Sí lo recibí»)
}

interface DemoStore {
  people: Record<string, PersonChanges>; // por número de documento
  certificates: Record<string, Certificate>;
  /** Decisiones de la entidad por folio: las ve la persona en Mi espacio aunque recargue. */
  decisions?: Record<string, Decision>;
}

export interface Decision {
  label: string; // «Aprobada», «Rechazada», «Información pendiente», «Entregada»…
  at: string; // ISO con hora
  reason?: string;
}

const KEY = "empatia.demo.v1";

function empty(): DemoStore {
  return { people: {}, certificates: {} };
}

export function readStore(): DemoStore {
  if (typeof window === "undefined") return empty();
  try {
    const raw = window.localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as DemoStore) : empty();
  } catch {
    return empty();
  }
}

export function updateStore(mutate: (store: DemoStore) => void): void {
  const store = readStore();
  mutate(store);
  try {
    window.localStorage.setItem(KEY, JSON.stringify(store));
  } catch {
    // Sin espacio o modo privado: la demo sigue en memoria de la página.
  }
}

export function changesFor(store: DemoStore, number: string): PersonChanges {
  store.people[number] ??= { businesses: [], requests: [], reports: [], disputed: [] };
  return store.people[number];
}

/** Retraso simulado de red (300–600 ms), como pide frontend/AGENTS.md. */
export function delay(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 300 + Math.random() * 300));
}

/** Guarda la decisión de la entidad sobre un folio (solicitud, disputa o duplicado). */
export function recordDecision(folio: string, decision: Decision): void {
  updateStore((store) => {
    store.decisions = { ...store.decisions, [folio]: decision };
  });
}

export function decisionFor(folio: string): Decision | undefined {
  return readStore().decisions?.[folio];
}
