"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3, Building2 } from "lucide-react";
import { isCurrent, SiteMenu } from "./SiteMenu";

const icon = "size-5 shrink-0";
const link = "inline-flex min-h-touch items-center gap-1.5 whitespace-nowrap px-1 text-sm font-semibold text-primary underline-offset-4 hover:underline sm:px-2";
const active = "underline decoration-2";

/** Navegación del encabezado: «Soy de una entidad», «Control ciudadano» (con punto azul) y el menú. */
export function SiteNav() {
  const pathname = usePathname();
  const entity = isCurrent(pathname, "/entidades");
  const control = isCurrent(pathname, "/tablero");
  return (
    <div className="flex items-center gap-1 sm:gap-2">
      {/* En celular «Entidades» queda dentro del menú para que todo quepa en 360 px. */}
      <Link href="/entidades" aria-current={entity ? "page" : undefined} className={`${link} max-sm:hidden ${entity ? active : ""}`}>
        <Building2 aria-hidden className={icon} />
        <span>Soy de una entidad</span>
      </Link>
      {/* Botón limpio (sin fondo) con un punto azul para llamar la atención. */}
      <Link
        href="/tablero"
        aria-current={control ? "page" : undefined}
        aria-label="Control ciudadano: ver cómo se usan los recursos"
        className={`relative ${link} ${control ? active : ""}`}
      >
        <BarChart3 aria-hidden className={`${icon} hidden sm:block`} />
        <span>Control ciudadano</span>
        <span aria-hidden className="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full bg-blue-600" />
      </Link>
      <SiteMenu />
    </div>
  );
}
