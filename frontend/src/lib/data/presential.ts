// Puntos de atención presencial: API real o resultados precalculados por el mismo modelo (modo mock).

import { apiFetch } from "@/lib/api/client";
import type { PresentialDepartment, PresentialPlan } from "@/types/presential";
import { entityToken } from "./api-entity";
import { delay } from "./mock-store";
import type { Repository } from "./repository";

type PresentialPart = Pick<Repository, "getPresentialDepartments" | "optimizePresentialPoints">;

export const apiPresentialRepository: PresentialPart = {
  getPresentialDepartments() {
    return apiFetch<PresentialDepartment[]>("/atencion-presencial/departamentos", { token: entityToken() });
  },
  optimizePresentialPoints(department, points) {
    return apiFetch<PresentialPlan>("/atencion-presencial/optimizar", {
      method: "POST",
      token: entityToken(),
      body: { department_name: department, points },
    });
  },
};

type Fixture = { departments: PresentialDepartment[]; plans: Record<string, Record<string, PresentialPlan>> };

// Resultados precalculados con backend/app/ai/presential_points.py (k = 1..10 por departamento, sin solicitudes).
const fixture = () => import("./presential-fixture.json").then((m) => m.default as unknown as Fixture);

export const mockPresentialRepository: PresentialPart = {
  async getPresentialDepartments() {
    await delay();
    return (await fixture()).departments;
  },
  async optimizePresentialPoints(department, points) {
    await delay();
    const plans = (await fixture()).plans[department];
    if (!plans) throw new Error("No hay datos de conectividad para ese departamento.");
    const keys = Object.keys(plans).map(Number);
    const k = Math.min(points, Math.max(...keys));
    return plans[String(k)];
  },
};
