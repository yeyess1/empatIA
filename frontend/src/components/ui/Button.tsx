import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { LoaderCircle } from "lucide-react";

export type ButtonVariant = "primary" | "secondary" | "quiet" | "danger";

const BASE =
  "inline-flex min-h-touch items-center justify-center gap-2 rounded-lg px-5 text-base font-semibold " +
  "transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-60 " +
  "aria-disabled:cursor-not-allowed aria-disabled:opacity-60";

const VARIANTS: Record<ButtonVariant, string> = {
  primary: "bg-primary text-white hover:bg-primary-hover active:bg-primary-hover",
  secondary: "border-2 border-primary bg-surface text-primary hover:bg-divider",
  quiet: "text-primary underline-offset-4 hover:underline px-2",
  danger: "border-2 border-danger bg-surface text-danger hover:bg-divider",
};

export function buttonClasses(variant: ButtonVariant = "primary", block = false, extra = ""): string {
  return `${BASE} ${VARIANTS[variant]} ${block ? "w-full" : ""} ${extra}`.trim();
}

interface ButtonProps extends ComponentProps<"button"> {
  variant?: ButtonVariant;
  block?: boolean;
  /** Muestra un indicador y bloquea el botón mientras se envía. */
  pending?: boolean;
  pendingLabel?: string;
  icon?: ReactNode;
}

export function Button({
  variant = "primary",
  block = false,
  pending = false,
  pendingLabel = "Enviando…",
  icon,
  className = "",
  children,
  type = "button",
  disabled,
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={buttonClasses(variant, block, className)}
      disabled={disabled || pending}
      aria-busy={pending || undefined}
      {...props}
    >
      {pending ? <LoaderCircle aria-hidden className="size-5 animate-spin" /> : icon}
      <span>{pending ? pendingLabel : children}</span>
    </button>
  );
}

interface ButtonLinkProps extends ComponentProps<typeof Link> {
  variant?: ButtonVariant;
  block?: boolean;
  icon?: ReactNode;
}

export function ButtonLink({
  variant = "primary",
  block = false,
  icon,
  className = "",
  children,
  ...props
}: ButtonLinkProps) {
  return (
    <Link className={buttonClasses(variant, block, className)} {...props}>
      {icon}
      <span>{children}</span>
    </Link>
  );
}
