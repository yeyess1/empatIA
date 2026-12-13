// Vista 2.6 · Registro de una entrega individual. Espeja contracts (POST /entregas, GET /mi-entidad).

// working_capital y tax_relief siguen en el catálogo (datos y programas existentes), pero el
// formulario 2.6 ya no los ofrece. «other» = apoyo fuera de la lista, con su especificación en details.
export type DeliverySupportType =
  | "transfer" | "working_capital" | "rent" | "repair" | "credit" | "humanitarian_kit" | "tax_relief" | "other";

export type LegalBasis = "public" | "A" | "B";
export type BeneficiaryKind = "natural_person" | "public_entity" | "organization";
export type DeliveryDocType = "CC" | "CE" | "PPT" | "PEP";

export interface ComunaOption { id: string; name: string }

export interface MunicipalityOption {
  code: string; // DIVIPOLA
  name: string;
  department: string;
  comunas: ComunaOption[];
}

export interface DeliveryProgram {
  id: string;
  name: string;
  supportTypes: { code: DeliverySupportType; label: string }[];
  municipalities: { code: string; name: string }[];
  /** null = todas las comunas de sus municipios. */
  comunaIds: string[] | null;
  amountPerPerson: number | null;
  validTo: string | null;
}

export interface DeliveryAgreement {
  number: string;
  publicEntityName: string;
  validTo: string;
  daysToExpire: number;
  municipalities: { code: string; name: string }[];
  supportTypes: { code: DeliverySupportType; label: string }[];
}

/** Lo que la pantalla necesita antes de empezar: encabezado legal, programas y municipios. */
export interface DeliveryContext {
  entityName: string;
  header: string;
  legalBasis: LegalBasis | null;
  legalBasisLabel: string | null;
  requiresConsent: boolean;
  agreement: DeliveryAgreement | null;
  programs: DeliveryProgram[];
  municipalities: MunicipalityOption[];
}

/** Estado del formulario (todo en texto mientras se edita). */
export interface DeliveryDraft {
  programId: string;
  beneficiaryKind: BeneficiaryKind;
  docType: DeliveryDocType;
  docNumber: string;
  minor: boolean;
  supportType: DeliverySupportType | "";
  amount: string;
  /** Donación en especie sin valor estimado (kit, reparación u «Otro»): el valor se guarda null. */
  inKind: boolean;
  deliveredAt: string; // YYYY-MM-DD
  details: Record<string, string>;
  receiptCode: string;
  municipalityCode: string;
  zone: "urban" | "rural" | "";
  comunaId: string;
  neighborhood: string;
  consentMedium: string;
  consentDate: string;
  consentCode: string;
  consentCollectedBy: string;
  custodyDeclared: boolean;
}

export interface DuplicateResolution { alertId: string; justification: string }

export interface DuplicateAlert {
  alertId: string;
  message: string;
  supportLabel: string;
  documentMasked: string;
}

export interface DeliveryReceipt {
  folio: string;
  documentMasked: string;
  beneficiaryLabel: string;
  programName: string;
  supportLabel: string;
  amount: number | null;
  inKind?: boolean;
  deliveredAt: string;
  place: string;
  receiptCode: string | null;
  legalBasisLabel: string;
  legalHeader: string;
  statusLabel: string;
  justification: string | null;
}

export type SubmitDeliveryResult =
  | { kind: "created"; receipt: DeliveryReceipt }
  | { kind: "duplicate"; alert: DuplicateAlert };
