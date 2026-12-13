// Utilidades de los mapas, sin librerías: proyección, trazado SVG y clases de color.
// Todo llega en EPSG:4326 (lon, lat). A escala de ciudad o región basta una proyección
// equirrectangular corregida por cos(latitud): las formas no se deforman a simple vista.

import type { ComunaGeometry } from "@/types/dashboard";

type Ring = number[][];

export interface Shape {
  id: string;
  geometry: ComunaGeometry;
}

/** Recuadro geográfico: [oeste, sur, este, norte] en grados. */
export type BBox = [number, number, number, number];

function polygonsOf(g: ComunaGeometry): Ring[][] {
  return g.type === "Polygon" ? [g.coordinates] : g.coordinates;
}

export function bboxOf(shapes: Shape[]): BBox {
  let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
  for (const f of shapes)
    for (const poly of polygonsOf(f.geometry))
      for (const ring of poly)
        for (const [lon, lat] of ring) {
          if (lon < w) w = lon;
          if (lon > e) e = lon;
          if (lat < s) s = lat;
          if (lat > n) n = lat;
        }
  return [w, s, e, n];
}

export interface Projector {
  width: number;
  height: number;
  /** Lon/lat → coordenadas del viewBox. */
  point: (lon: number, lat: number) => [number, number];
  /** Trazo SVG de un polígono; lo que cae fuera del recuadro lo recorta el propio viewBox. */
  path: (g: ComunaGeometry) => string;
}

/** Proyección que encaja un recuadro geográfico en un ancho fijo (el alto sale de la forma). */
export function projector([w, s, e, n]: BBox, width: number, pad = 8): Projector {
  const kx = Math.cos((((s + n) / 2) * Math.PI) / 180);
  const spanX = Math.max((e - w) * kx, 1e-9);
  const spanY = Math.max(n - s, 1e-9);
  const scale = (width - pad * 2) / spanX;
  const height = Math.round(spanY * scale + pad * 2);
  const point = (lon: number, lat: number): [number, number] => [pad + (lon - w) * kx * scale, pad + (n - lat) * scale];
  const path = (g: ComunaGeometry) =>
    polygonsOf(g)
      .flatMap((poly) => poly.map((ring) => `M${ring.map(([lon, lat]) => point(lon, lat).map((v) => v.toFixed(1)).join(",")).join("L")}Z`))
      .join("");
  return { width, height, point, path };
}

export interface ProjectedShape {
  id: string;
  path: string;
  /** Centro del recuadro de la forma, en unidades del viewBox (para el tooltip con teclado). */
  cx: number;
  cy: number;
}

export interface Projection {
  width: number;
  height: number;
  shapes: ProjectedShape[];
}

/** Ajusta un grupo de comunas (una ciudad) a un ancho fijo y devuelve sus trazos SVG. */
export function project(features: Shape[], width = 640, pad = 8): Projection {
  const p = projector(bboxOf(features), width, pad);
  const shapes = features.map((f) => {
    const [w, s, e, n] = bboxOf([f]);
    const [x0, y0] = p.point(w, n);
    const [x1, y1] = p.point(e, s);
    return { id: f.id, path: p.path(f.geometry), cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
  });
  return { width: p.width, height: p.height, shapes };
}

export const CLASSES = 5;

/** Clases de color del mapa. Las cifras (personas, pesos) son enteras: cada clase es un rango sin solapes. */
export interface Classes {
  min: number;
  max: number;
  /** Límite superior (incluido) de cada clase, salvo la última, que llega hasta `max`. */
  breaks: number[];
  /** Paso de la rampa (1 a 5) de cada clase: con menos de 5 clases se saltan pasos para que se distingan. */
  steps: number[];
}

/**
 * Hasta 5 clases de igual intervalo entre el mínimo y el máximo visibles. Si hay 5 valores distintos o menos
 * (p. ej. todas las comunas entre 12 y 14 personas), una clase por valor: nunca rangos como «12 – 12».
 */
export function classesOf(values: number[]): Classes {
  if (values.length === 0) return { min: 0, max: 0, breaks: [], steps: [] };
  const min = Math.min(...values);
  const max = Math.max(...values);
  if (max === min) return { min, max, breaks: [], steps: [3] };
  const n = Math.min(CLASSES, max - min + 1);
  const breaks =
    n < CLASSES
      ? Array.from({ length: n - 1 }, (_, i) => min + i)
      : Array.from({ length: CLASSES - 1 }, (_, i) => Math.floor(min + ((max - min) / CLASSES) * (i + 1)));
  const steps = Array.from({ length: n }, (_, i) => Math.round(1 + (i * (CLASSES - 1)) / (n - 1)));
  return { min, max, breaks, steps };
}

/** Paso de la rampa (1 a 5) de un valor; null si la cifra está protegida. */
export function classOf(value: number | null, c: Classes): number | null {
  if (value == null) return null;
  const i = c.breaks.findIndex((b) => value <= b);
  return c.steps[i === -1 ? c.steps.length - 1 : i] ?? 3;
}

/** Rango de cada clase para la leyenda: [desde, hasta, paso de la rampa]. */
export function rangesOf(c: Classes): [number, number, number][] {
  return c.steps.map((step, i) => [i === 0 ? c.min : c.breaks[i - 1] + 1, i === c.steps.length - 1 ? c.max : c.breaks[i], step]);
}

export const seqColor = (k: number | null) => (k == null ? "var(--viz-empty)" : `var(--viz-seq-${k})`);
