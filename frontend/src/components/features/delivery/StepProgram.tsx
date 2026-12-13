import { Choice } from "@/components/ui/Choice";
import { formatDate, formatMoney } from "@/lib/format";
import { ChoiceGroup, StepHeading, type StepProps } from "./shared";

/** Paso 1 · Programa: de él salen el tipo de apoyo, el municipio y el valor sugerido. */
export function StepProgram({ draft, ctx, errors, onChange }: StepProps) {
  const choose = (id: string) => {
    const p = ctx.programs.find((x) => x.id === id);
    if (!p) return;
    const same = id === draft.programId; // el tipo de apoyo se elige en el paso 3: nunca viene marcado
    const muni = p.municipalities.length === 1 ? p.municipalities[0].code : draft.municipalityCode;
    onChange({
      programId: id,
      supportType: same ? draft.supportType : "",
      details: same ? draft.details : {},
      amount: same ? draft.amount : p.amountPerPerson ? String(p.amountPerPerson) : "",
      receiptCode: same ? draft.receiptCode : "",
      municipalityCode: muni,
      comunaId: muni === draft.municipalityCode ? draft.comunaId : "",
    });
  };

  return (
    <>
      <StepHeading title="¿De qué programa es la entrega?">Solo aparecen los programas abiertos de tu entidad.</StepHeading>
      <ChoiceGroup id="programId" legend="Programa" error={errors.programId}>
        {ctx.programs.map((p) => (
          <Choice
            key={p.id}
            type="radio"
            name="programa"
            checked={draft.programId === p.id}
            onChange={() => choose(p.id)}
            title={p.name}
            description={
              <>
                {p.supportTypes.map((s) => s.label).join(", ")} · {p.municipalities.map((m) => m.name).join(", ")}
                {p.amountPerPerson ? <> · <span className="tabular">{formatMoney(p.amountPerPerson)}</span> por persona</> : null}
                {p.validTo ? <> · hasta <span className="tabular">{formatDate(p.validTo)}</span></> : null}
              </>
            }
          />
        ))}
      </ChoiceGroup>
    </>
  );
}
