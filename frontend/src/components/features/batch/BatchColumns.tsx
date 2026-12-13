import { Select } from "@/components/ui/Field";
import type { BatchField, ColumnMatch } from "@/types/entity";

const FIELD_LABEL: Record<BatchField, string> = {
  tipo_documento: "Tipo de documento",
  numero_documento: "Número de documento",
  tipo_apoyo: "Tipo de apoyo",
  valor: "Valor",
  fecha_entrega: "Fecha de entrega",
  municipio: "Municipio",
  zona: "Zona (urbana o rural)",
  comuna: "Comuna",
  programa: "Programa",
  ignorar: "No usar esta columna",
};

interface Props {
  columns: ColumnMatch[];
  onChange: (index: number, field: BatchField) => void;
  duplicated: BatchField[];
}

/** Paso 3 · Relacionar columnas: el sistema sugiere y la persona confirma. */
export function BatchColumns({ columns, onChange, duplicated }: Props) {
  return (
    <div className="overflow-x-auto rounded-xl border border-border bg-surface">
      <table className="w-full min-w-[32rem] text-left">
        <caption className="sr-only">Relación entre las columnas de tu archivo y la plantilla</caption>
        <thead className="border-b border-border text-sm text-muted">
          <tr>
            <th scope="col" className="p-3 font-semibold">Columna en tu archivo</th>
            <th scope="col" className="p-3 font-semibold">Corresponde a</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-divider">
          {columns.map((col, i) => {
            const repeated = col.suggested !== "ignorar" && duplicated.includes(col.suggested);
            return (
              <tr key={`${col.header}-${i}`}>
                <th scope="row" className="tabular p-3 font-normal">{col.header}</th>
                <td className="p-3">
                  <Select
                    aria-label={`Columna ${col.header}`}
                    value={col.suggested}
                    onChange={(e) => onChange(i, e.target.value as BatchField)}
                    aria-invalid={repeated || undefined}
                  >
                    {Object.entries(FIELD_LABEL).map(([value, label]) => (
                      <option key={value} value={value}>{label}</option>
                    ))}
                  </Select>
                  {repeated && <p className="mt-1 text-sm font-semibold text-danger">Dos columnas apuntan al mismo campo. Deja solo una.</p>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function duplicatedFields(columns: ColumnMatch[]): BatchField[] {
  const used = columns.map((c) => c.suggested).filter((f) => f !== "ignorar");
  return used.filter((f, i) => used.indexOf(f) !== i);
}
