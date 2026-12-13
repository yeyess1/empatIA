"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { BarChart3, Bell, ClipboardPlus, Home, Inbox, LogIn, LogOut, Menu, Upload, UserRound, X } from "lucide-react";
import { EntityAssistant } from "@/components/features/entity/EntityAssistant";
import { ButtonLink } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { useStoredValue } from "@/hooks/useStoredValue";
import { saveEntitySession, STORAGE_KEYS } from "@/lib/session";
import type { EntitySession } from "@/types/entity";

type NavItem = { label: string; Icon: typeof Home; href?: string; count?: number };

const NAV: NavItem[] = [
  { label: "Inicio", Icon: Home, href: "/entidades/inicio" },
  { label: "Registrar entrega", Icon: ClipboardPlus, href: "/entidades/entregas/nueva" },
  { label: "Cargar archivo", Icon: Upload, href: "/entidades/carga" },
  { label: "Solicitudes", Icon: Inbox, count: 12 },
  { label: "Alertas", Icon: Bell, count: 5 },
  { label: "Tablero", Icon: BarChart3, href: "/tablero" },
];

/** Marco de la vista de la entidad: barra lateral en escritorio, menú desplegable en móvil. */
export function EntityShell({ children }: { children: (session: EntitySession) => ReactNode }) {
  const session = useStoredValue<EntitySession>(STORAGE_KEYS.entity);
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);

  if (session === undefined) return <div className="p-6"><Notice tone="loading" title="Cargando…" /></div>;
  if (session === null) {
    return (
      <main className="mx-auto w-full max-w-md p-6">
        <Notice title="Ingresa para ver tu entidad" action={<ButtonLink href="/entidades" icon={<LogIn aria-hidden className="size-5" />}>Ir al inicio de sesión</ButtonLink>}>
          Usa tu correo institucional o un acceso de demostración.
        </Notice>
      </main>
    );
  }

  const logout = () => {
    saveEntitySession(null);
    router.push("/entidades");
  };

  const nav = (
    <nav aria-label="Menú de la entidad" className="flex flex-1 flex-col justify-between gap-6">
      <ul className="flex flex-col gap-1">
        {NAV.map(({ label, Icon, href, count }) => {
          const current = href === pathname;
          const body = (
            <>
              <Icon aria-hidden className="size-5 shrink-0" />
              <span className="flex-1">{label}</span>
              {count !== undefined && <span className="tabular rounded-md bg-divider px-1.5 text-sm">{count}</span>}
              {!href && <span className="text-xs text-muted">Pronto</span>}
            </>
          );
          const base = "flex min-h-touch items-center gap-3 rounded-lg px-3 font-semibold";
          return (
            <li key={label}>
              {href ? (
                <Link href={href} aria-current={current ? "page" : undefined} onClick={() => setOpen(false)} className={`${base} ${current ? "bg-divider text-primary shadow-[inset_3px_0_0_var(--primary)]" : "text-foreground hover:bg-divider"}`}>
                  {body}
                </Link>
              ) : (
                <span aria-disabled className={`${base} text-muted`}>{body}</span>
              )}
            </li>
          );
        })}
      </ul>
      <ul className="flex flex-col gap-1 border-t border-divider pt-3">
        <li className="flex min-h-touch items-center gap-3 px-3 text-sm text-muted">
          <UserRound aria-hidden className="size-5" />
          <span className="truncate">{session.email}</span>
        </li>
        <li>
          <button type="button" onClick={logout} className="flex min-h-touch w-full items-center gap-3 rounded-lg px-3 font-semibold hover:bg-divider">
            <LogOut aria-hidden className="size-5" />
            <span>Salir</span>
          </button>
        </li>
      </ul>
    </nav>
  );

  return (
    <div className="flex min-h-dvh flex-col lg:flex-row">
      <aside className="hidden w-64 shrink-0 flex-col gap-6 border-r border-border bg-surface p-4 lg:flex">
        <Brand />
        {nav}
      </aside>
      <header className="flex min-h-16 items-center justify-between border-b border-border bg-surface px-4 lg:hidden">
        <Brand />
        <button type="button" aria-expanded={open} aria-controls="menu-movil" onClick={() => setOpen((o) => !o)} className="inline-flex min-h-touch items-center gap-2 px-2 font-semibold text-primary">
          {open ? <X aria-hidden className="size-5" /> : <Menu aria-hidden className="size-5" />}
          <span>Menú</span>
        </button>
      </header>
      {open && (
        <div id="menu-movil" className="flex flex-col border-b border-border bg-surface p-4 lg:hidden">
          {nav}
        </div>
      )}
      <main id="contenido" className="min-w-0 flex-1 px-4 pt-6 pb-28 sm:px-6 lg:px-10 lg:pt-8">
        <div className="mx-auto max-w-5xl">{children(session)}</div>
      </main>
      <EntityAssistant session={session} />
    </div>
  );
}

function Brand() {
  return (
    <Link href="/entidades/inicio" className="flex min-h-touch flex-col justify-center">
      <span className="font-serif text-2xl font-semibold text-primary">EmpatIA</span>
      <span className="tabular text-xs tracking-widest text-muted uppercase">Entidades</span>
    </Link>
  );
}
