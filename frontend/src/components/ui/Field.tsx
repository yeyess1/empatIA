import type { ComponentProps, ReactNode } from "react";
import { CircleAlert } from "lucide-react";

export const CONTROL_CLASSES =
  "block min-h-touch w-full rounded-lg border border-field bg-surface px-3 text-base text-foreground " +
  "placeholder:text-muted aria-invalid:border-2 aria-invalid:border-danger";

interface FieldProps {
  id: string;
  label: ReactNode;
  hint?: ReactNode;
  error?: string;
  children: ReactNode;
  className?: string;
}

/**
 * Etiqueta + control + ayuda + error. El control recibe el mismo `id` y debe
 * enlazar `aria-describedby` con `describedBy(id, hint, error)`.
 */
export function Field({ id, label, hint, error, children, className = "" }: FieldProps) {
  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      <label htmlFor={id} className="font-semibold">
        {label}
      </label>
      {children}
      {hint && (
        <p id={`${id}-hint`} className="text-sm text-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="flex items-start gap-1.5 text-sm font-semibold text-danger" role="alert">
          <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}

export function describedBy(id: string, hint?: unknown, error?: unknown): string | undefined {
  const ids = [hint ? `${id}-hint` : "", error ? `${id}-error` : ""].filter(Boolean);
  return ids.length ? ids.join(" ") : undefined;
}

export function Input({ className = "", ...props }: ComponentProps<"input">) {
  return <input className={`${CONTROL_CLASSES} ${className}`} {...props} />;
}

export function Select({ className = "", children, ...props }: ComponentProps<"select">) {
  return (
    <select className={`${CONTROL_CLASSES} appearance-auto pr-8 ${className}`} {...props}>
      {children}
    </select>
  );
}

export function Textarea({ className = "", ...props }: ComponentProps<"textarea">) {
  return <textarea className={`${CONTROL_CLASSES} min-h-28 py-2 ${className}`} {...props} />;
}
