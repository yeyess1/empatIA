"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  BarChart3, Building2, FileSearch, Home, Map as MapIcon, Menu, MessagesSquare, ShieldAlert, Store, UserRound, X,
} from "lucide-react";

const icon = "size-5 shrink-0";

/** Todas las vistas del comerciante, con un título claro y para qué sirve cada una. */
const OPTIONS = [
  { href: "/", label: "Inicio", hint: "Consulta con tu cédula si ya tienes un apoyo", icon: <Home aria-hidden className={icon} /> },
  { href: "/registro", label: "Registrarme y pedir apoyo", hint: "Un solo formulario para tu negocio y tu solicitud", icon: <Store aria-hidden className={icon} /> },
  { href: "/mi-espacio", label: "Mi espacio", hint: "Tus apoyos, solicitudes y reportes", icon: <UserRound aria-hidden className={icon} /> },
  { href: "/codigo", label: "Consultar estado con un código", hint: "Tu folio SOL-, REP- o de registro", icon: <FileSearch aria-hidden className={icon} /> },
  { href: "/reportar", label: "Reportar algo irregular", hint: "Cobros, intermediarios o apoyos que no llegaron", icon: <ShieldAlert aria-hidden className={icon} /> },
  { href: "/tablero", label: "Control ciudadano", hint: "Transparencia: cómo se usan los recursos", icon: <BarChart3 aria-hidden className={icon} /> },
  { href: "/tablero#donde-llegan", label: "Dónde llegan los apoyos", hint: "Mapa y tabla por comuna", icon: <MapIcon aria-hidden className={icon} /> },
  { href: "/chat/pedir", label: "Asistente (chat)", hint: "Pide tu apoyo conversando, con voz si quieres", icon: <MessagesSquare aria-hidden className={icon} /> },
  { href: "/entidades", label: "Soy de una entidad", hint: "Alcaldías y fundaciones que entregan apoyos", icon: <Building2 aria-hidden className={icon} /> },
];

/** La vista actual: la ruta exacta (sin #) o una de sus subrutas, salvo el inicio. */
export function isCurrent(pathname: string, href: string): boolean {
  if (href.includes("#")) return false;
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

/** Menú hamburguesa de todas las vistas: navega y se cierra solo. */
export function SiteMenu() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        button.current?.focus();
      }
    };
    const onPointer = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!panel.current?.contains(target) && !button.current?.contains(target)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [open]);

  return (
    <>
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-controls="menu-sitio"
        aria-label={open ? "Cerrar menú" : "Abrir menú con todas las secciones"}
        onClick={() => setOpen((o) => !o)}
        className="inline-flex min-h-touch min-w-touch items-center justify-center gap-1.5 rounded-lg px-2 font-semibold text-primary hover:bg-divider"
      >
        {open ? <X aria-hidden className="size-6" /> : <Menu aria-hidden className="size-6" />}
        <span className="hidden sm:inline">Menú</span>
      </button>
      {open && (
        <nav
          ref={panel}
          id="menu-sitio"
          aria-label="Todas las secciones"
          className="absolute inset-x-0 top-full z-40 max-h-[75dvh] overflow-y-auto rounded-b-xl border border-t-0 border-border bg-surface p-2 shadow-lg"
        >
          <ul className="flex flex-col">
            {OPTIONS.map((o) => {
              const current = isCurrent(pathname, o.href);
              return (
                <li key={o.href}>
                  <Link
                    href={o.href}
                    onClick={() => setOpen(false)}
                    aria-current={current ? "page" : undefined}
                    className={`flex min-h-touch items-center gap-3 rounded-lg px-3 py-2 text-primary hover:bg-divider ${
                      current ? "bg-divider/70 underline decoration-2 underline-offset-4" : ""
                    }`}
                  >
                    {o.icon}
                    <span className="flex flex-col">
                      <span className="font-semibold">{o.label}</span>
                      <span className="text-sm text-muted no-underline">{o.hint}</span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      )}
    </>
  );
}
