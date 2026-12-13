import Link from "next/link";
import { Plus, Store } from "lucide-react";
import { Choice } from "@/components/ui/Choice";
import { modalityLabel } from "@/lib/catalogs";
import type { RequestDraft } from "@/lib/drafts";
import type { Business } from "@/types";

interface StepBusinessProps {
  businesses: Business[];
  draft: RequestDraft;
  onChange: (patch: Partial<RequestDraft>) => void;
  error?: string;
}

/** Paso 1 · Tu negocio: se elige una unidad productiva del registro; no se vuelven a pedir sus datos. */
export function StepBusiness({ businesses, draft, onChange, error }: StepBusinessProps) {
  return (
    <fieldset className="flex flex-col gap-3" aria-describedby={error ? "negocio-error" : undefined}>
      <legend className="mb-2 text-lg font-semibold">¿Para cuál negocio pides el apoyo?</legend>
      {businesses.map((b) => (
        <Choice
          key={b.folio}
          type="radio"
          name="negocio"
          value={b.folio}
          checked={draft.businessFolio === b.folio}
          onChange={() => onChange({ businessFolio: b.folio, losses: draft.losses.length ? draft.losses : b.losses })}
          icon={<Store aria-hidden className="size-5 shrink-0 text-muted" />}
          title={b.name}
          description={`${b.formal ? "Formal" : modalityLabel(b.modality)} · ${b.city} · Comuna ${b.comuna}`}
        />
      ))}
      {error && (
        <p id="negocio-error" role="alert" className="text-sm font-semibold text-danger">{error}</p>
      )}
      <Link href="/registro" className="inline-flex min-h-touch items-center gap-2 self-start font-semibold text-primary underline-offset-4 hover:underline">
        <Plus aria-hidden className="size-5" />
        <span>Registrar otro negocio</span>
      </Link>
    </fieldset>
  );
}
