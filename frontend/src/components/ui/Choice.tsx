import type { ComponentProps, ReactNode } from "react";

interface ChoiceProps extends Omit<ComponentProps<"input">, "type" | "title"> {
  type: "checkbox" | "radio";
  title: ReactNode;
  description?: ReactNode;
  icon?: ReactNode;
}

/** Opción grande (≥ 48 px) para casillas y opciones de catálogo. Toda la tarjeta es tocable. */
export function Choice({ type, title, description, icon, className = "", ...props }: ChoiceProps) {
  return (
    <label
      className={`flex min-h-touch cursor-pointer items-center gap-3 rounded-lg border border-field bg-surface px-3 py-2.5 has-checked:border-2 has-checked:border-primary has-focus-visible:outline-3 has-focus-visible:outline-focus ${className}`}
    >
      <input type={type} className="size-5 shrink-0 accent-primary focus-visible:outline-none" {...props} />
      {icon}
      <span className="flex flex-col">
        <span className="font-semibold">{title}</span>
        {description && <span className="text-sm text-muted">{description}</span>}
      </span>
    </label>
  );
}
