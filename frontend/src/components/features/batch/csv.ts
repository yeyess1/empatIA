// Utilidades de CSV en el navegador: plantilla, lectura de encabezados e informe de errores.

import type { BatchRowIssue } from "@/types/entity";

export const TEMPLATE_HEADERS = [
  "tipo_documento", "numero_documento", "tipo_apoyo", "valor", "fecha_entrega", "municipio", "zona", "comuna", "programa",
];

const TEMPLATE_EXAMPLE = ["CC", "1088000000", "Capital de trabajo", "1000000", "2026-09-15", "Pereira", "Urbana", "Centro", "Reactívate Pereira – Capital de trabajo"];

export function downloadCsv(fileName: string, rows: string[][]): void {
  // BOM para que Excel abra bien las tildes; separador ; (configuración regional de Colombia).
  const text = "﻿" + rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(";")).join("\r\n");
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}

export function downloadTemplate(): void {
  downloadCsv("plantilla_entregas_empatia.csv", [TEMPLATE_HEADERS, TEMPLATE_EXAMPLE]);
}

export function downloadErrorReport(errors: BatchRowIssue[]): void {
  downloadCsv("informe_errores_lote.csv", [["fila", "documento", "error"], ...errors.map((e) => [String(e.row), e.doc, e.detail])]);
}

/** Lee la primera línea de un .csv (separador ; o ,). Para .xlsx devuelve undefined: lo lee el servidor. */
export async function readCsvHeaders(file: File): Promise<string[] | undefined> {
  if (!file.name.toLowerCase().endsWith(".csv")) return undefined;
  const firstLine = (await file.slice(0, 4096).text()).replace(/^﻿/, "").split(/\r?\n/)[0] ?? "";
  const separator = firstLine.split(";").length >= firstLine.split(",").length ? ";" : ",";
  const headers = firstLine.split(separator).map((h) => h.trim().replace(/^"|"$/g, "")).filter(Boolean);
  return headers.length ? headers : undefined;
}
