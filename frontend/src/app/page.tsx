import Link from "next/link";
import { BarChart3, Building2, FileSearch, Flag, MessagesSquare, NotebookPen, Store } from "lucide-react";
import { ConsultForm } from "@/components/features/citizen/ConsultForm";
import { CitizenShell } from "@/components/layout/CitizenShell";
import { ButtonLink } from "@/components/ui/Button";
import { Receipt } from "@/components/ui/Receipt";

const icon = "size-5 shrink-0";

// Vista 1.1 · Inicio del comerciante. Componente de servidor: solo el formulario es interactivo.
export default function HomePage() {
  return (
    <CitizenShell>
      <h1 className="font-serif text-3xl font-semibold">Apoyos por el sismo</h1>
      <p className="mt-2 text-muted">Consulta qué ayudas tienes y cómo va tu solicitud.</p>

      <Receipt as="section" className="mt-5" labelledBy="consulta-titulo">
        <h2 id="consulta-titulo" className="sr-only">Consultar mis apoyos</h2>
        <ConsultForm />
      </Receipt>

      <section className="mt-8 border-t border-border pt-6" aria-labelledby="registro-titulo">
        <h2 id="registro-titulo" className="text-lg font-semibold">¿Tienes un negocio afectado?</h2>
        <p className="mt-1 text-muted">Regístrate una vez y podrás pedir apoyos.</p>
        <ButtonLink href="/registro" variant="secondary" block className="mt-3" icon={<Store aria-hidden className={icon} />}>
          Registrarme
        </ButtonLink>
      </section>

      <section className="mt-8 border-t border-border pt-6" aria-labelledby="solicitar-titulo">
        <h2 id="solicitar-titulo" className="text-lg font-semibold">¿Quieres solicitar un apoyo?</h2>
        <p className="mt-1 text-muted">Elige cómo. Puedes cambiar de camino sin perder nada.</p>
        <div className="mt-3 flex flex-col gap-3">
          <ButtonLink href="/solicitar" variant="secondary" block icon={<NotebookPen aria-hidden className={icon} />}>
            Llenar el formulario
          </ButtonLink>
          {/* El chat se carga solo si se toca: sin prefetch para no gastar datos. */}
          <ButtonLink href="/chat/pedir" prefetch={false} variant="secondary" block icon={<MessagesSquare aria-hidden className={icon} />}>
            Que me guíen (chat)
          </ButtonLink>
        </div>
      </section>

      <nav className="mt-8 flex flex-col border-t border-border pt-4" aria-label="Otras opciones">
        <HomeLink href="/codigo" icon={<FileSearch aria-hidden className={icon} />}>Tengo un código de solicitud</HomeLink>
        <HomeLink href="/chat/reportar" icon={<Flag aria-hidden className={icon} />} noPrefetch>Reportar algo irregular</HomeLink>
        <HomeLink href="/tablero" icon={<BarChart3 aria-hidden className={icon} />}>Ver cómo se usan los recursos</HomeLink>
        <HomeLink href="/entidades" icon={<Building2 aria-hidden className={icon} />}>Soy de una entidad</HomeLink>
      </nav>
    </CitizenShell>
  );
}

function HomeLink({ href, icon, children, noPrefetch }: { href: string; icon: React.ReactNode; children: React.ReactNode; noPrefetch?: boolean }) {
  return (
    <Link
      href={href}
      prefetch={noPrefetch ? false : undefined}
      className="flex min-h-touch items-center gap-3 border-b border-divider font-semibold text-primary underline-offset-4 last:border-b-0 hover:underline"
    >
      {icon}
      <span>{children}</span>
    </Link>
  );
}
