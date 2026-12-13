// Punto único de acceso a datos para las vistas.
// NEXT_PUBLIC_DATA_SOURCE=mock (por defecto) usa los datos de ejemplo;
// NEXT_PUBLIC_DATA_SOURCE=api usa la API en NEXT_PUBLIC_API_URL.
// Importar con `await import("@/lib/data")` dentro de los manejadores para no cargarlo en la primera pantalla.

import { apiRepository } from "./api-repository";
import { mockRepository } from "./mock-repository";
import type { Repository } from "./repository";

export const dataSource = process.env.NEXT_PUBLIC_DATA_SOURCE === "api" ? "api" : "mock";

export const repo: Repository = dataSource === "api" ? apiRepository : mockRepository;

export type { ConsultResult, Repository } from "./repository";
