"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, LogOut } from "lucide-react";
import { CitizenShell } from "@/components/layout/CitizenShell";
import { maskDocument } from "@/lib/format";
import { saveCitizenSession } from "@/lib/session";
import { useCitizenSession } from "@/hooks/useCitizenSession";
import { MySpace } from "./MySpace";
import { SessionGate } from "./SessionGate";

export function MySpaceScreen() {
  const router = useRouter();
  const state = useCitizenSession();

  function logout() {
    saveCitizenSession(null);
    router.push("/");
  }

  const logoutButton =
    state.status === "active" ? (
      <button type="button" onClick={logout} className="inline-flex min-h-touch items-center gap-2 px-2 font-semibold text-primary">
        <LogOut aria-hidden className="size-5" />
        <span>Salir</span>
      </button>
    ) : undefined;

  return (
    <CitizenShell action={logoutButton}>
      <SessionGate>
        {(session) => (
          <>
            <h1 className="mb-4 text-lg">
              Hola · <span className="tabular">{maskDocument(session.docType, session.last4)}</span>
            </h1>
            <MySpace session={session} />
            {/* El chat queda solo en el botón flotante. */}
            <Link
              href="/tablero"
              className="mt-6 flex min-h-touch items-center justify-between gap-2 rounded-lg border-2 border-primary bg-surface px-4 font-semibold text-primary"
            >
              <span>Ver cómo se usan los recursos en mi ciudad</span>
              <ArrowRight aria-hidden className="size-5 shrink-0" />
            </Link>
          </>
        )}
      </SessionGate>
    </CitizenShell>
  );
}
