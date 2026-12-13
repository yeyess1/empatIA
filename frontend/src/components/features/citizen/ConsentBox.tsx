"use client";

import { useState, type ReactNode } from "react";

interface ConsentBoxProps {
  id: string;
  checked: boolean;
  onChange: (value: boolean) => void;
  error?: string;
  children: ReactNode; // texto corto de la autorización
}

/** Autorización de tratamiento de datos en lenguaje claro, con «Leer más». */
export function ConsentBox({ id, checked, onChange, error, children }: ConsentBoxProps) {
  const [more, setMore] = useState(false);
  return (
    <div className={`rounded-xl border bg-surface p-4 ${error ? "border-2 border-danger" : "border-border"}`}>
      <label htmlFor={id} className="flex cursor-pointer items-start gap-3">
        <input
          id={id}
          type="checkbox"
          className="mt-1 size-6 shrink-0 accent-primary"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
        />
        <span>{children}</span>
      </label>
      <button type="button" className="mt-1 min-h-touch font-semibold text-primary underline underline-offset-4" aria-expanded={more} onClick={() => setMore((m) => !m)}>
        {more ? "Leer menos" : "Leer más"}
      </button>
      {more && (
        <ul className="mt-1 list-disc pl-5 text-sm text-muted">
          <li>Tu cédula, tu fecha de expedición y tu celular se guardan cifrados.</li>
          <li>Las entidades ven tu cédula enmascarada (****0101), salvo la que revisa tu caso.</li>
          <li>En el tablero público solo salen cifras por comuna, nunca nombres.</li>
          <li>Puedes pedir que corrijan o borren tus datos cuando quieras.</li>
        </ul>
      )}
      {error && <p id={`${id}-error`} role="alert" className="mt-2 text-sm font-semibold text-danger">{error}</p>}
    </div>
  );
}
