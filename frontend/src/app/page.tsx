import Link from "next/link";
import { BarChart3, Building2, FileSearch, Store } from "lucide-react";
import { ConsultForm } from "@/components/features/citizen/ConsultForm";
import { ReportChoiceLink } from "@/components/features/report/ReportChoiceLink";
import { CitizenShell } from "@/components/layout/CitizenShell";
import { HomeMenu } from "@/components/layout/HomeMenu";
import { ButtonLink } from "@/components/ui/Button";
import { Receipt } from "@/components/ui/Receipt";

const icon = "size-5 shrink-0";

// Vista 1.1 · Inicio del comerciante. Componente de servidor: solo el formulario es interactivo.
export default function HomePage() {
  return (
    <CitizenShell
      action={
        <div className="flex items-center gap-1">
          {/* En celular «Entidades» queda dentro del menú para que todo quepa en 360 px. */}
          <Link href="/entidades" className="hidden min-h-touch items-center gap-2 px-2 text-sm font-semibold text-primary underline-offset-4 hover:underline sm:inline-flex">
            <Building2 aria-hidden className={icon} />
            <span>Soy de una entidad</span>
          </Link>
          {/* Control ciudadano: mismo estilo que «Entidades» (sin fondo) para no parecer el módulo activo. */}
          <Link
            href="/tablero"
            aria-label="Control ciudadano: ver cómo se usan los recursos"
            className="inline-flex min-h-touch items-center gap-1.5 whitespace-nowrap px-1 text-sm sm:px-2 font-semibold text-primary underline-offset-4 hover:underline"
          >
            <BarChart3 aria-hidden className={`${icon} hidden sm:block`} />
            <span>Control ciudadano</span>
          </Link>
          <HomeMenu />
        </div>
      }
    >
      <h1 className="font-serif text-3xl font-semibold">Apoyos por el sismo</h1>
      <p className="mt-3 text-xl leading-relaxed">
        EmpatIA es una herramienta para <strong>consultar y solicitar apoyos y subsidios</strong> para los
        comerciantes damnificados por el sismo de agosto de 2026.
      </p>
      <ol className="mt-4 flex flex-col gap-3 text-xl leading-snug">
        <li className="flex gap-3">
          <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary font-semibold text-white">1</span>
          <span><strong>Consulta aquí abajo</strong> si ya tienes un subsidio, con tu cédula.</span>
        </li>
        <li className="flex gap-3">
          <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary font-semibold text-white">2</span>
          <span>Si no lo tienes, <strong>regístrate y pide tu apoyo</strong> más abajo.</span>
        </li>
      </ol>

      <Receipt as="section" className="mt-5 scroll-mt-4" labelledBy="consulta-titulo">
        <span id="consulta" className="sr-only" />
        <h2 id="consulta-titulo" className="sr-only">Consultar mis apoyos</h2>
        <ConsultForm />
      </Receipt>

      <section className="mt-8 border-t border-border pt-6" aria-labelledby="registro-titulo">
        <h2 id="registro-titulo" className="text-lg font-semibold">¿Tienes un negocio afectado?</h2>
        <p className="mt-1 text-muted">En un solo formulario registras tu negocio y pides tu apoyo.</p>
        {/* El chat queda solo en el botón flotante. */}
        <ButtonLink href="/registro" block className="mt-3" icon={<Store aria-hidden className={icon} />}>
          Registrarme y pedir apoyo
        </ButtonLink>
      </section>

      <nav className="mt-8 flex flex-col border-t border-border pt-4" aria-label="Otras opciones">
        <HomeLink href="/codigo" icon={<FileSearch aria-hidden className={icon} />}>Tengo un código de solicitud</HomeLink>
        {/* Reportar: abre la elección entre el formulario (/reportar) y el chat. */}
        <ReportChoiceLink />
      </nav>
    </CitizenShell>
  );
}

function HomeLink({ href, icon, children }: { href: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="flex min-h-touch items-center gap-3 border-b border-divider font-semibold text-primary underline-offset-4 last:border-b-0 hover:underline"
    >
      {icon}
      <span>{children}</span>
    </Link>
  );
}
