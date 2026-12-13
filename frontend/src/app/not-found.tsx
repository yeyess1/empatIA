import { Home } from "lucide-react";
import { ButtonLink } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";

export default function NotFound() {
  return (
    <main className="mx-auto w-full max-w-md p-6">
      <Notice
        title="No encontramos esta página"
        action={
          <ButtonLink href="/" variant="secondary" icon={<Home aria-hidden className="size-5" />}>
            Volver al inicio
          </ButtonLink>
        }
      >
        Revisa la dirección o vuelve al inicio.
      </Notice>
    </main>
  );
}
