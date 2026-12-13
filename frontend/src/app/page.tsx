import Link from "next/link";
import { BarChart3, Building2, FileSearch, Flag, MessagesSquare, Store } from "lucide-react";
import { ConsultForm } from "@/components/features/citizen/ConsultForm";
import { CitizenShell } from "@/components/layout/CitizenShell";
import { ButtonLink } from "@/components/ui/Button";
import { Receipt } from "@/components/ui/Receipt";

const icon = "size-5 shrink-0";

// Vista 1.1 · Inicio del comerciante. Componente de servidor: solo el formulario es interactivo.
export default function HomePage() {
  return (
    <CitizenShell
      action={
        <Link href="/entidades" className="inline-flex min-h-touch items-center gap-2 px-2 text-sm font-semibold text-primary underline-offset-4 hover:underline">
          <Building2 aria-hidden className={icon} />
          <span>Soy de una entidad</span>
        </Link>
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
        <div className="mt-3 flex flex-col gap-3">
          <ButtonLink href="/registro" block icon={<Store aria-hidden className={icon} />}>
            Registrarme y pedir apoyo
          </ButtonLink>
          {/* El chat se carga solo si se toca: sin prefetch para no gastar datos. */}
          <ButtonLink href="/chat/pedir" prefetch={false} variant="secondary" block icon={<MessagesSquare aria-hidden className={icon} />}>
            Que me guíen (chat)
          </ButtonLink>
        </div>
      </section>

      <nav className="mt-8 flex flex-col border-t border-border pt-4" aria-label="Otras opciones">
        <HomeLink href="/codigo" icon={<FileSearch aria-hidden className={icon} />}>Tengo un código de solicitud</HomeLink>
        {/* El formulario de incidentes se construye aparte: por ahora el botón queda señalado. */}
        <span aria-disabled className="flex min-h-touch items-center gap-3 border-b border-divider font-semibold text-muted">
          <Flag aria-hidden className={icon} />
          <span className="flex-1">Reportar un incidente</span>
          <span className="rounded-md border border-border px-1.5 text-xs">Pronto</span>
        </span>
        <HomeLink href="/tablero" icon={<BarChart3 aria-hidden className={icon} />}>Ver cómo se usan los recursos</HomeLink>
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
