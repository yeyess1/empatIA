/** Progreso de un formulario por pasos: «Paso 2 de 3 · Qué te pasó» + barra segmentada. */
export function Steps({ current, total, title }: { current: number; total: number; title: string }) {
  return (
    <div>
      <p className="text-sm text-muted">
        <span className="tabular">
          Paso {current} de {total}
        </span>{" "}
        · {title}
      </p>
      <div
        className="mt-2 grid gap-1.5"
        style={{ gridTemplateColumns: `repeat(${total}, minmax(0, 1fr))` }}
        role="progressbar"
        aria-valuemin={1}
        aria-valuemax={total}
        aria-valuenow={current}
        aria-label={`Paso ${current} de ${total}`}
      >
        {Array.from({ length: total }, (_, i) => (
          <span key={i} className={`h-1.5 rounded-full ${i < current ? "bg-primary" : "bg-border"}`} />
        ))}
      </div>
    </div>
  );
}
