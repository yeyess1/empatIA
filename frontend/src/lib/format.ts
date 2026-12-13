import type { DocType, PublicStatus, RequestState, SupportType } from "@/types";

const money = new Intl.NumberFormat("es-CO", {
  style: "currency",
  currency: "COP",
  maximumFractionDigits: 0,
});

/** $ 1.000.000 */
export function formatMoney(value: number): string {
  return money.format(value).replace(/ /g, " ");
}

/** $ 890 M (cifras grandes del inicio de la entidad) */
export function formatMillions(value: number): string {
  return `$ ${new Intl.NumberFormat("es-CO").format(Math.round(value / 1_000_000))} M`;
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat("es-CO").format(value);
}

const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/** «15 sep 2026» a partir de AAAA-MM-DD (sin zonas horarias: es una fecha de calendario). */
export function formatDate(iso: string, withYear = true): string {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return withYear ? `${d} ${MONTHS[m - 1]} ${y}` : `${d} ${MONTHS[m - 1]}`;
}

/** «12 nov 2026 15:40» */
export function formatDateTime(iso: string): string {
  const time = iso.length > 10 ? iso.slice(11, 16) : "";
  return `${formatDate(iso)}${time ? ` ${time}` : ""}`;
}

/** La cédula siempre enmascarada: «CC ****0101». */
export function maskDocument(docType: DocType, last4: string): string {
  return `${docType} ****${last4}`;
}

export const SUPPORT_LABEL: Record<SupportType, string> = {
  transferencia: "Transferencia",
  capital_trabajo: "Capital de trabajo",
  reposicion_puesto: "Reposición de puesto",
  auxilio_arriendo: "Auxilio de arriendo",
  mercado: "Mercado",
};

export const DOC_LABEL: Record<DocType, string> = {
  CC: "Cédula de ciudadanía",
  CE: "Cédula de extranjería",
  PPT: "Permiso por Protección Temporal",
  NIT: "NIT (negocio)",
};

export function publicStatusOf(state: RequestState): PublicStatus {
  if (state === "entregada") return "recibido";
  if (state === "rechazada" || state === "cancelada") return "no_entregado";
  return "en_proceso";
}

export function nowIso(): string {
  return localIso(new Date().toISOString());
}

/** Fecha con hora de la API (UTC) → «AAAA-MM-DDTHH:mm» en la hora local de quien la ve. */
export function localIso(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
