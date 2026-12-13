import type { Certificate } from "@/types";

function stepsFor(certificate: Certificate): string[] {
  switch (certificate.kind) {
    case "solicitud":
      return [
        `${certificate.entity ?? "La entidad"} revisa tu solicitud (hasta 10 días hábiles).`,
        "Te avisamos al celular.",
        "Consulta cómo va con tu cédula o con este folio.",
      ];
    case "registro":
      return [
        "Tu negocio ya está en el registro único de comerciantes.",
        "Ya puedes pedir un apoyo cuando lo necesites.",
        "Si algo cambia en tu negocio, actualízalo con este folio.",
      ];
    case "reporte":
      return [
        "Revisamos tu reporte. No publicamos nombres.",
        "Lo enviamos al ente de control que corresponda.",
        "Consulta en qué va con este folio.",
      ];
    case "lote":
      return ["Las entregas quedaron registradas.", "El tablero se actualiza con este lote."];
  }
}

/** «Qué sigue»: pasos numerados en frases cortas. */
export function NextSteps({ certificate }: { certificate: Certificate }) {
  return (
    <section aria-labelledby="que-sigue" className="mt-6">
      <h2 id="que-sigue" className="text-lg font-semibold">Qué sigue</h2>
      <ol className="mt-2 flex flex-col gap-2">
        {stepsFor(certificate).map((text, i) => (
          <li key={text} className="flex gap-3">
            <span aria-hidden className="tabular flex size-7 shrink-0 items-center justify-center rounded-full border-2 border-primary text-sm font-semibold text-primary">
              {i + 1}
            </span>
            <span className="pt-0.5">{text}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
