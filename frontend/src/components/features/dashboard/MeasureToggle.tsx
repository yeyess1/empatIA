import { MEASURES, type Measure } from "./measure";

/** «Ver cifras en»: personas o dinero. Va junto al mapa; cambia el mapa, la tabla por comuna, las barras por tipo y la torta por entidad. */
export function MeasureToggle({ value, onChange }: { value: Measure; onChange: (m: Measure) => void }) {
  return (
    <fieldset className="flex flex-col gap-1">
      <legend className="mb-1 text-sm font-semibold text-muted">Ver cifras en</legend>
      <div className="inline-flex gap-1 rounded-lg border border-border bg-background p-1">
        {(Object.keys(MEASURES) as Measure[]).map((m) => (
          <label
            key={m}
            className={`inline-flex min-h-touch cursor-pointer items-center rounded-md px-4 font-semibold transition-colors has-[:focus-visible]:outline has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-primary ${
              value === m ? "bg-primary text-white" : "text-primary hover:bg-divider"
            }`}
          >
            <input type="radio" name="medida" value={m} checked={value === m} onChange={() => onChange(m)} className="sr-only" />
            {MEASURES[m].option}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
