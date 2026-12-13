"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { describedBy, Field, Input } from "@/components/ui/Field";

const FOLIO = /^(SOL|REG|REP|ENT|LOTE)-\d{4}-\d{4,6}$/;

export function FolioForm() {
  const router = useRouter();
  const [folio, setFolio] = useState("");
  const [error, setError] = useState<string>();

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // Acepta «sol 2026 000123» o «SOL_2026_000123»: espacios y guiones bajos pasan a guiones.
    const clean = folio.trim().toUpperCase().replace(/[\s_]+/g, "-").replace(/-+/g, "-");
    if (!FOLIO.test(clean)) {
      setError("Escríbelo así: SOL-2026-000123");
      return;
    }
    router.push(`/constancia/${clean}`);
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
      <Field id="folio" label="Código o folio" hint="Ejemplo: SOL-2026-000123" error={error}>
        <Input
          id="folio"
          className="tabular uppercase"
          autoCapitalize="characters"
          autoComplete="off"
          value={folio}
          onChange={(e) => {
            setFolio(e.target.value);
            setError(undefined);
          }}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy("folio", true, error)}
        />
      </Field>
      <Button type="submit" block icon={<Search aria-hidden className="size-5" />}>
        Buscar
      </Button>
    </form>
  );
}
