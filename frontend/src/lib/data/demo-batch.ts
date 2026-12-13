// Archivo de ejemplo demo_pereira_lote.csv (Flujo 8), generado en el navegador para el modo api.
// 50 filas sintéticas: 2 con errores (cédula dañada por Excel y fecha inexistente) y 3 posibles
// duplicados (María, que ya recibió capital de trabajo, y dos cédulas repetidas en el archivo).

const COMUNAS: [string, string][] = [
  ["Centro", "Lago Uribe"], ["Cuba", "Villa del Prado"], ["Boston", "Boston"], ["Villa Santana", "Las Brisas"],
  ["El Oso", "El Remanso"], ["Universidad", "Los Álamos"], ["Consotá", "Galicia"], ["Ferrocarril", "Matecaña"],
];
const VALUES = ["800.000", "1.000.000", "1.200.000", "1.500.000", "900.000"];

export const DEMO_BATCH_NAME = "demo_pereira_lote.csv";

export function demoBatchFile(): File {
  const rows = Array.from({ length: 50 }, (_, i) => {
    const n = i + 1;
    const [comuna, barrio] = COMUNAS[n % COMUNAS.length];
    const day = String(1 + (n % 27)).padStart(2, "0");
    return ["CC", `99012${String(n).padStart(5, "0")}`, "Capital de trabajo", VALUES[n % VALUES.length], `${day}/11/2026`, "Pereira", "Urbana", comuna, barrio, `RC-${String(n).padStart(4, "0")}`];
  });
  rows[7][1] = "9,90E+09"; // error: cédula convertida por Excel
  rows[32][4] = "31/02/2026"; // error: fecha que no existe
  rows[16][1] = "1088000101"; // duplicado contra la base: María ya recibió capital de trabajo
  rows[28][1] = rows[3][1]; // duplicados dentro del archivo
  rows[43][1] = rows[11][1];
  const header = "TIPO DOC;CEDULA;Tipo de apoyo;Valor;Fecha de entrega;Municipio;Zona;Comuna;Barrio;Comprobante";
  const text = [header, ...rows.map((r) => r.join(";"))].join("\r\n") + "\r\n";
  return new File([text], DEMO_BATCH_NAME, { type: "text/csv" });
}
