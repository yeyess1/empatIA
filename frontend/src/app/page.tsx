import Link from "next/link";
import { BarChart3, Building2, FileSearch, Store } from "lucide-react";
import { ConsultForm } from "@/components/features/citizen/ConsultForm";
import { ReportChoiceLink } from "@/components/features/report/ReportChoiceLink";
import { CitizenShell } from "@/components/layout/CitizenShell";
import { ButtonLink } from "@/components/ui/Button";
import { Receipt } from "@/components/ui/Receipt";

const icon = "size-5 shrink-0";

// Vista 1.1 · Inicio del comerciante. Componente de servidor: solo el formulario es interactivo.
export default function HomePage() {
  return (
    <CitizenShell
      action={
        <div className="flex items-center gap-1 sm:gap-2">
          <Link href="/entidades" className="inline-flex min-h-touch items-center gap-2 px-2 text-sm font-semibold text-primary underline-offset-4 hover:underline">
            <Building2 aria-hidden className={`${icon} hidden sm:block`} />
            <span className="sm:hidden">Entidades</span>
            <span className="hidden sm:inline">Soy de una entidad</span>
          </Link>
          {/* Transparencia: protagonista en el encabezado, texto corto para que quepa en celular. */}
          <Link
            href="/tablero"
            aria-label="Ver cómo se usan los recursos"
            className="inline-flex min-h-touch items-center gap-1.5 whitespace-nowrap rounded-lg bg-primary px-3 text-sm font-semibold text-white hover:bg-primary-hover"
          >
            <BarChart3 aria-hidden className={icon} />
            <span className="sm:hidden">Recursos</span>
            <span className="hidden sm:inline">Ver recursos</span>
          </Link>
        </div>
      }
    >
      <h1 className="font-serif text-3xl font-semibold">Apoyos por el sismo</h1>
      <p className="mt-2 text-muted">Consulta qué ayudas tienes y cómo va tu solicitud.</p>

      <Receipt as="section" className="mt-5" labelledBy="consulta-titulo">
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
