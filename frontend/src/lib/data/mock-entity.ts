import { DEMO_FOLIOS, MOCK_ENTITY_HOME, MOCK_ENTITY_USERS, mockBatchPreview } from "@/lib/mocks";
import { nowIso } from "@/lib/format";
import { delay } from "./mock-store";
import type { Repository } from "./repository";

type EntityPart = Pick<
  Repository,
  "entityLogin" | "entityDemoLogin" | "getEntityHome" | "previewBatch" | "confirmBatch"
>;

export const mockEntityRepository: EntityPart = {
  async entityLogin(email) {
    await delay();
    // En la demo cualquier contraseña sirve para las cuentas precargadas.
    // Con la API real esto será Supabase Auth.
    const user = Object.values(MOCK_ENTITY_USERS).find(
      (u) => u.email.toLowerCase() === email.trim().toLowerCase(),
    );
    return user ?? null;
  },

  async entityDemoLogin(role) {
    await delay();
    return MOCK_ENTITY_USERS[role];
  },

  async getEntityHome() {
    await delay();
    return MOCK_ENTITY_HOME;
  },

  async previewBatch(file) {
    await delay();
    return mockBatchPreview(file.name, file.headers);
  },

  async confirmBatch(_batchId, decisions) {
    await delay();
    const preview = mockBatchPreview("lote");
    const accepted = decisions.filter((d) => d.action === "registrar").length;
    return {
      folio: DEMO_FOLIOS.lote,
      registered: preview.ready + accepted,
      excluded: preview.errors.length + (decisions.length - accepted),
      issuedAt: nowIso(),
    };
  },
};
