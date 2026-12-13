import type { Metadata } from "next";
import { BackButton } from "@/components/layout/BackButton";
import { Logo } from "@/components/ui/Logo";
import Link from "next/link";
import { ClipboardList, CopyCheck, MessageSquareReply } from "lucide-react";
import { LoginForm } from "@/components/features/entity/LoginForm";
import { RegisterEntityLink } from "@/components/features/entity/RegisterEntityLink";

export const metadata: Metadata = { title: "Entidades · Ingresar" };

const FEATURES = [
  { Icon: ClipboardList, text: "Registra entregas" },
  { Icon: CopyCheck, text: "Evita duplicados antes de entregar" },
  { Icon: MessageSquareReply, text: "Responde solicitudes ciudadanas" },
];

// Vista 2.1 · Inicio de sesión de entidades (escritorio primero, 1440 px; en móvil se apila).
export default function EntityLoginPage() {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <aside className="flex flex-col justify-between gap-10 border-b border-border bg-background px-6 py-8 lg:border-r lg:border-b-0 lg:px-16 lg:py-14">
        <div>
          <BackButton className="mb-2" />
          <Link href="/" className="flex min-h-touch w-fit items-center" aria-label="EmpatIA, ir al inicio"><Logo size={48} priority /></Link>
          <p className="tabular text-xs tracking-widest text-muted uppercase">Entidades / Acceso institucional</p>
        </div>
        <div className="hidden lg:block">
          <p className="tabular text-xs tracking-widest text-muted uppercase">Registro público de apoyos</p>
          <p className="mt-4 max-w-md font-serif text-4xl leading-tight font-semibold">Cada entrega, con responsable y constancia.</p>
          <ul className="mt-8 max-w-md">
            {FEATURES.map(({ Icon, text }) => (
              <li key={text} className="flex min-h-touch items-center gap-3 border-b border-divider">
                <Icon aria-hidden className="size-5 text-muted" />
                <span>{text}</span>
              </li>
            ))}
          </ul>
        </div>
        <p className="tabular hidden text-xs tracking-widest text-muted uppercase lg:block">Pereira / Manizales / Cali</p>
      </aside>

      <main id="contenido" className="flex items-start justify-center bg-surface/40 px-4 py-8 lg:items-center lg:px-10">
        <div className="w-full max-w-md rounded-xl border border-border bg-surface p-6 shadow-sm sm:p-8">
          <p className="tabular flex justify-between border-b border-divider pb-3 text-xs tracking-widest text-muted uppercase">
            <span>EmpatIA / Entidades</span>
            <span>01</span>
          </p>
          <h1 className="mt-4 font-serif text-2xl font-semibold">Ingresa a tu entidad</h1>
          <p className="mt-1 mb-5 text-muted">Accede al registro de apoyos de tu organización. Cada persona entra con su propio correo.</p>
          <LoginForm />
          <RegisterEntityLink />
        </div>
      </main>
    </div>
  );
}
