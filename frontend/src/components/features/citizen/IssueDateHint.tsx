/** Dibujo liviano (SVG en línea, < 1 KB) del reverso de la cédula señalando la fecha de expedición. */
export function IssueDateHint() {
  return (
    <figure className="rounded-lg border border-divider bg-background p-3">
      <svg viewBox="0 0 320 180" role="img" aria-labelledby="cedula-hint-title" className="h-auto w-full">
        <title id="cedula-hint-title">Reverso de la cédula con la fecha y el lugar de expedición resaltados abajo</title>
        <rect x="2" y="2" width="316" height="176" rx="12" fill="#fff" stroke="#8f897d" strokeWidth="2" />
        <rect x="20" y="22" width="120" height="10" rx="3" fill="#dcd7cc" />
        <rect x="20" y="42" width="180" height="10" rx="3" fill="#dcd7cc" />
        <rect x="20" y="62" width="150" height="10" rx="3" fill="#dcd7cc" />
        <rect x="236" y="20" width="64" height="80" rx="6" fill="#eae6dc" />
        <rect x="14" y="112" width="210" height="50" rx="8" fill="none" stroke="#1f3a52" strokeWidth="3" strokeDasharray="6 4" />
        <text x="24" y="132" fontSize="13" fill="#181a1f" fontFamily="monospace">14-MAR-2005 PEREIRA</text>
        <text x="24" y="152" fontSize="11" fill="#5a5f69" fontFamily="sans-serif">FECHA Y LUGAR DE EXPEDICIÓN</text>
      </svg>
      <figcaption className="mt-2 text-sm text-muted">
        Está en el reverso de tu cédula, abajo: «Fecha y lugar de expedición». No es tu fecha de nacimiento.
      </figcaption>
    </figure>
  );
}
