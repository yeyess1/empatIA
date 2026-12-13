"use client";

import { useEffect, useState } from "react";
import { FileSearch, Home, NotebookPen, UserRound } from "lucide-react";
import { ButtonLink } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { useCitizenSession } from "@/hooks/useCitizenSession";
import type { Certificate } from "@/types";
import { CertificateCard } from "./CertificateCard";
import { NextSteps } from "./NextSteps";
import { ShareButtons } from "./ShareButtons";

type Load = { status: "loading" } | { status: "missing" } | { status: "ready"; certificate: Certificate };

export function CertificateScreen({ folio }: { folio: string }) {
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const session = useCitizenSession();

  useEffect(() => {
    let active = true;
    import("@/lib/data")
      .then(({ repo }) => repo.getCertificate(folio))
      .then((certificate) => active && setLoad(certificate ? { status: "ready", certificate } : { status: "missing" }))
      .catch(() => active && setLoad({ status: "missing" }));
    return () => {
      active = false;
    };
  }, [folio]);

  if (load.status === "loading") return <Notice tone="loading" title="Buscando la constancia…" />;
  if (load.status === "missing") {
    return (
      <Notice
        title="No encontramos esa constancia"
        action={<ButtonLink href="/codigo" variant="secondary" icon={<FileSearch aria-hidden className="size-5" />}>Escribir otro código</ButtonLink>}
      >
        Revisa el folio. Se ve así: SOL-2026-000123.
      </Notice>
    );
  }

  const { certificate } = load;
  const shareTitle = { solicitud: "Constancia de Solicitud", registro: "Constancia de Registro", reporte: "Constancia de Reporte", lote: "Constancia de Lote" }[certificate.kind];
  const loggedIn = session.status === "active";

  return (
    <>
      {/* Este contenedor es el que se captura como imagen al tocar «Compartir». */}
      <div id="constancia-captura" className="rounded-xl">
        <CertificateCard certificate={certificate} stamp />
      </div>
      <div className="mt-4">
        <ShareButtons folio={certificate.folio} targetId="constancia-captura" title={shareTitle} />
      </div>
      <NextSteps certificate={certificate} />
      <div className="mt-8 flex flex-col gap-3">
        {certificate.kind === "registro" && (
          <ButtonLink href="/solicitar" block icon={<NotebookPen aria-hidden className="size-5" />}>
            Solicitar un apoyo ahora
          </ButtonLink>
        )}
        <ButtonLink
          href={loggedIn ? "/mi-espacio" : "/"}
          variant="secondary"
          block
          icon={loggedIn ? <UserRound aria-hidden className="size-5" /> : <Home aria-hidden className="size-5" />}
        >
          {loggedIn ? "Ir a Mi espacio" : "Volver al inicio"}
        </ButtonLink>
      </div>
    </>
  );
}
