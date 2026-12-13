// Implementación sobre la API FastAPI (endpoints de docs/producto/02-solucion.md · Modelo de datos).
// Hoy contracts/openapi.json solo publica /health: las formas de respuesta son SUPUESTOS
// alineados con src/types y se ajustan cuando el backend exporte el contrato.

import { apiFetch } from "@/lib/api/client";
import type { Certificate, CitizenSession, CitizenSpace } from "@/types";
import type { BatchPreview, BatchResult, EntityHome } from "@/types/entity";
import type { ConsultResult, Repository } from "./repository";

export const apiRepository: Repository = {
  async consult(input) {
    const result = await apiFetch<ConsultResult | { found: false }>("/consulta", {
      method: "POST",
      body: { tipo_doc: input.docType, numero: input.number, fecha_expedicion: input.issueDate },
    });
    return "session" in result ? result : null;
  },

  getSpace(token) {
    return apiFetch<CitizenSpace>("/consulta/mi-espacio", { token });
  },

  disputeDelivery(token, deliveryFolio) {
    return apiFetch<Certificate>(`/entregas/${encodeURIComponent(deliveryFolio)}/disputa`, {
      method: "POST",
      token,
    });
  },

  register(input) {
    return apiFetch<{ certificate: Certificate; session: CitizenSession }>("/registro", {
      method: "POST",
      body: input,
    });
  },

  submitRequest(input) {
    const { token, ...body } = input;
    return apiFetch<Certificate>("/solicitudes", { method: "POST", token, body });
  },

  createReport(input) {
    const { token, ...body } = input;
    return apiFetch<Certificate>("/reportes", { method: "POST", token, body });
  },

  getCertificate(folio) {
    return apiFetch<Certificate | null>(`/constancias/${encodeURIComponent(folio)}`);
  },

  async entityLogin() {
    // Pendiente: Supabase Auth (correo y contraseña). Ver frontend/AGENTS.md §8.
    throw new Error("El inicio de sesión con Supabase Auth aún no está conectado");
  },

  async entityDemoLogin() {
    throw new Error("El acceso de demostración con Supabase Auth aún no está conectado");
  },

  getEntityHome() {
    return apiFetch<EntityHome>("/entidad/inicio");
  },

  previewBatch(file) {
    // Con la API real se envía el archivo como multipart; queda pendiente al existir POST /lotes.
    return apiFetch<BatchPreview>("/lotes", { method: "POST", body: { nombre: file.name } });
  },

  confirmBatch(batchId, decisions) {
    return apiFetch<BatchResult>(`/lotes/${encodeURIComponent(batchId)}/confirmar`, {
      method: "POST",
      body: { decisiones: decisions },
    });
  },
};
