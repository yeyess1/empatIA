// Límites estáticos de los mapas (public/data, EPSG:4326). Se piden una sola vez por visita:
// las cifras de cada comuna llegan con el tablero (/tablero), así que el mapa no necesita otra llamada a la API.

import type { ComunaGeometry } from "@/types/dashboard";

export interface Department {
  name: string;
  geometry: ComunaGeometry;
}

function fetchJson<T>(url: string): Promise<T> {
  return fetch(url).then((r) => (r.ok ? (r.json() as Promise<T>) : Promise.reject(new Error(`${url}: ${r.status}`))));
}

let comunas: Promise<Map<string, ComunaGeometry>> | null = null;
let departments: Promise<Department[]> | null = null;

/** Polígonos oficiales de las 52 comunas, por id de comuna (el mismo `comuna_id` de la API). */
export function comunaShapes(): Promise<Map<string, ComunaGeometry>> {
  if (!comunas) {
    comunas = fetchJson<{ features: { geometry: ComunaGeometry; properties: { comuna_id: string } }[] }>("/data/comunas.geojson").then(
      (fc) => new Map(fc.features.map((f) => [f.properties.comuna_id, f.geometry])),
    );
    comunas.catch(() => (comunas = null)); // un fallo no se guarda: «Intentar de nuevo» vuelve a pedirlo
  }
  return comunas;
}

/** Departamentos de Colombia (Natural Earth, dominio público) para el mapa de ubicación. */
export function colombiaDepartments(): Promise<Department[]> {
  if (!departments) {
    departments = fetchJson<{ features: { properties: { name: string }; geometry: ComunaGeometry }[] }>("/data/colombia.geojson").then(
      (fc) => fc.features.map((f) => ({ name: f.properties.name, geometry: f.geometry })),
    );
    departments.catch(() => (departments = null));
  }
  return departments;
}
