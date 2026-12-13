"use client";

import { Select } from "./Field";

export interface DateParts {
  day: string;
  month: string;
  year: string;
}

export const EMPTY_DATE: DateParts = { day: "", month: "", year: "" };

const MONTHS = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
];
const DAYS = Array.from({ length: 31 }, (_, i) => String(i + 1));
const FIRST_YEAR = 1950;
const LAST_YEAR = 2026;
const YEARS = Array.from({ length: LAST_YEAR - FIRST_YEAR + 1 }, (_, i) => String(LAST_YEAR - i));

/** AAAA-MM-DD, o null si falta una parte o la fecha no existe (31 de febrero). */
export function toIsoDate({ day, month, year }: DateParts): string | null {
  if (!day || !month || !year) return null;
  const d = Number(day);
  const m = Number(month);
  const y = Number(year);
  const check = new Date(Date.UTC(y, m - 1, d));
  if (check.getUTCMonth() !== m - 1) return null;
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

interface DateSelectProps {
  id: string;
  value: DateParts;
  onChange: (value: DateParts) => void;
  invalid?: boolean;
  describedBy?: string;
}

/**
 * Fecha en tres listas (día, mes, año): los calendarios nativos confunden en Android de gama baja.
 * El texto de la leyenda lo pone el componente padre (fieldset/legend).
 */
export function DateSelect({ id, value, onChange, invalid, describedBy }: DateSelectProps) {
  const set = (part: keyof DateParts) => (e: React.ChangeEvent<HTMLSelectElement>) =>
    onChange({ ...value, [part]: e.target.value });
  return (
    <div className="grid grid-cols-[4.25rem_minmax(0,1fr)_5rem] gap-2">
      <Select id={`${id}-day`} className="px-2!" aria-label="Día" value={value.day} onChange={set("day")} aria-invalid={invalid || undefined} aria-describedby={describedBy}>
        <option value="">Día</option>
        {DAYS.map((d) => (
          <option key={d} value={d}>{d}</option>
        ))}
      </Select>
      <Select id={`${id}-month`} className="px-2!" aria-label="Mes" value={value.month} onChange={set("month")} aria-invalid={invalid || undefined} aria-describedby={describedBy}>
        <option value="">Mes</option>
        {MONTHS.map((m, i) => (
          <option key={m} value={String(i + 1)}>{m}</option>
        ))}
      </Select>
      <Select id={`${id}-year`} className="px-2!" aria-label="Año" value={value.year} onChange={set("year")} aria-invalid={invalid || undefined} aria-describedby={describedBy}>
        <option value="">Año</option>
        {YEARS.map((y) => (
          <option key={y} value={y}>{y}</option>
        ))}
      </Select>
    </div>
  );
}
