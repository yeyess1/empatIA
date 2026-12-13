"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { BarChart3, Building2, FileSearch, Menu, MessagesSquare, Search, ShieldAlert, Store, X } from "lucide-react";

const icon = "size-5 shrink-0";

/** Todas las opciones del inicio, para quien no quiere (o no sabe) deslizar hasta abajo. */
const OPTIONS = [
  { href: "/#consulta", label: "Consultar si tengo un apoyo", icon: <Search aria-hidden className={icon} /> },
  { href: "/registro", label: "Registrarme y pedir apoyo", icon: <Store aria-hidden className={icon} /> },
  { href: "/chat/pedir", label: "Pedir apoyo con ayuda del chat", icon: <MessagesSquare aria-hidden className={icon} /> },
  { href: "/codigo", label: "Tengo un código de solicitud", icon: <FileSearch aria-hidden className={icon} /> },
  { href: "/reportar", label: "Reportar algo irregular", icon: <ShieldAlert aria-hidden className={icon} /> },
  { href: "/tablero", label: "Control ciudadano: cómo se usan los recursos", icon: <BarChart3 aria-hidden className={icon} /> },
  { href: "/entidades", label: "Soy de una entidad", icon: <Building2 aria-hidden className={icon} /> },
];

/** Menú hamburguesa del inicio (Vista 1.1). */
export function HomeMenu() {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        button.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-controls="menu-inicio"
        aria-label={open ? "Cerrar menú" : "Abrir menú con todas las opciones"}
        onClick={() => setOpen((o) => !o)}
        className="inline-flex min-h-touch min-w-touch items-center justify-center gap-1.5 rounded-lg px-2 font-semibold text-primary hover:bg-divider"
      >
        {open ? <X aria-hidden className="size-6" /> : <Menu aria-hidden className="size-6" />}
        <span className="hidden sm:inline">Menú</span>
      </button>
      {open && (
        <nav
          id="menu-inicio"
          aria-label="Todas las opciones"
          className="absolute inset-x-0 top-full z-40 rounded-b-xl border border-t-0 border-border bg-surface p-2 shadow-lg"
        >
          <ul className="flex flex-col">
            {OPTIONS.map((o) => (
              <li key={o.href}>
                <Link
                  href={o.href}
                  onClick={() => setOpen(false)}
                  className="flex min-h-touch items-center gap-3 rounded-lg px-3 py-2 font-semibold text-primary hover:bg-divider"
                >
                  {o.icon}
                  <span>{o.label}</span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </>
  );
}
