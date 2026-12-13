// Catálogos de la Vista 2.6. Los códigos son los de la API (POST /entregas · details por tipo de apoyo).

import type { BeneficiaryKind, DeliveryDocType, DeliverySupportType } from "@/types/delivery";

export const STEP_TITLES = ["Programa", "Beneficiario", "Apoyo", "Ubicación", "Base legal", "Revisión"] as const;

export const SUPPORT_LABELS: Record<DeliverySupportType, string> = {
  transfer: "Transferencia",
  working_capital: "Capital de trabajo",
  rent: "Arriendo",
  repair: "Reparación",
  credit: "Crédito",
  humanitarian_kit: "Kit humanitario",
  tax_relief: "Alivio tributario",
  other: "Otro",
};

/** Tipos que el formulario 2.6 ya no ofrece (siguen existiendo en programas, entregas previas y otras vistas). */
export const HIDDEN_FORM_TYPES: readonly DeliverySupportType[] = ["working_capital", "tax_relief"];

/** Las 6 opciones del paso «Apoyo», en este orden y siempre visibles. */
export const FORM_SUPPORT_TYPES = ["transfer", "rent", "repair", "credit", "humanitarian_kit", "other"] as const satisfies readonly DeliverySupportType[];

interface AuthorizedScope {
  legalBasis: string | null;
  agreement: { supportTypes: { code: DeliverySupportType }[] } | null;
}

/** Por qué un tipo no se puede elegir (null = habilitado): en Ruta A, lo que no cubre el convenio. «Otro» siempre se puede. */
export function supportBlockReason(type: DeliverySupportType, scope: AuthorizedScope): string | null {
  if (type === "other") return null;
  if (scope.legalBasis === "A" && scope.agreement && !scope.agreement.supportTypes.some((s) => s.code === type)) {
    return "No incluido en tu convenio";
  }
  return null;
}

/** «Otro: Herramientas de cocina» o la etiqueta del tipo. */
export function supportText(type: DeliverySupportType | "", details: Record<string, string>): string {
  if (!type) return "—";
  const spec = details.specification?.trim();
  return type === "other" && spec ? `${SUPPORT_LABELS.other}: ${spec}` : SUPPORT_LABELS[type];
}

export const BENEFICIARY_KINDS: { value: BeneficiaryKind; label: string; description: string }[] = [
  { value: "natural_person", label: "Persona natural", description: "Comerciante o persona del hogar afectado" },
  { value: "organization", label: "Organización", description: "Asociación, cooperativa o junta" },
  { value: "public_entity", label: "Entidad pública", description: "Otra entidad que recibe el apoyo" },
];

export const DOC_TYPES: { value: DeliveryDocType; label: string }[] = [
  { value: "CC", label: "Cédula de ciudadanía (CC)" },
  { value: "CE", label: "Cédula de extranjería (CE)" },
  { value: "PPT", label: "Permiso por Protección Temporal (PPT)" },
  { value: "PEP", label: "Permiso Especial de Permanencia (PEP)" },
];

export const ZONES = [
  { value: "urban", label: "Urbana" },
  { value: "rural", label: "Rural" },
] as const;

export interface DetailField {
  key: string;
  label: string;
  /** «amount» es el valor de la entrega (draft.amount): cada tipo lo nombra y ubica a su manera. */
  kind: "text" | "textarea" | "money" | "number" | "select" | "amount";
  placeholder?: string;
  options?: { value: string; label: string }[];
  optional?: boolean;
  maxLength?: number;
  /** Etiqueta corta para el resumen y la revisión (si difiere de la del campo). */
  summaryLabel?: string;
  /** Ocupa las dos columnas en escritorio. */
  wide?: boolean;
  /** No se repite como fila del resumen (ya va dentro de «Apoyo»). */
  hideInSummary?: boolean;
  /** Mensaje cuando falta (mismo texto que la API). */
  missing: string;
}

/** Valor de la entrega. `optional`: puede quedar vacío o marcarse como donación en especie. */
const amount = (label: string, optional = false): DetailField => ({ key: "amount", label, kind: "amount", optional, hideInSummary: true, missing: "" });

export const IN_KIND_LABEL = "Donación en especie, sin valor estimado";
export const IN_KIND_TEXT = "En especie · sin valor estimado";

/** Campos adicionales por tipo de apoyo, en el orden del formulario (Vista 2.6). Sin entrada = sin campos. */
export const DETAIL_FIELDS: Partial<Record<DeliverySupportType, DetailField[]>> = {
  transfer: [
    {
      key: "medium", label: "Medio", kind: "select", missing: "Indica el medio: banco, billetera digital o giro.",
      options: [
        { value: "bank", label: "Banco" },
        { value: "digital_wallet", label: "Billetera digital" },
        { value: "money_order", label: "Giro" },
      ],
    },
    { key: "transaction_number", label: "Referencia de la transacción (código del pago, no el monto)", kind: "text", placeholder: "NQ-88412093", summaryLabel: "Referencia", missing: "Falta el número de la transacción." },
    amount("Valor entregado (COP)"),
  ],
  rent: [
    { key: "monthly_amount_cop", label: "Valor mensual (COP)", kind: "money", placeholder: "357000", missing: "Indica el valor mensual del arriendo." },
    { key: "months", label: "Número de meses", kind: "number", placeholder: "3", missing: "Indica los meses de arriendo (1 a 24)." },
  ],
  repair: [
    { key: "repaired_item", label: "Qué se reparó", kind: "text", placeholder: "Techo y vitrina del puesto", missing: "Indica qué se reparó." },
    { key: "materials", label: "Materiales", kind: "text", placeholder: "Tejas, láminas y tornillería", optional: true, missing: "" },
    amount("Valor (COP)", true),
  ],
  credit: [
    amount("Monto (COP)"),
    { key: "interest_rate", label: "Tasa (%)", summaryLabel: "Tasa", kind: "number", placeholder: "0,9", missing: "Indica la tasa de interés." },
    { key: "term_months", label: "Plazo (meses)", kind: "number", placeholder: "18", missing: "Indica el plazo en meses." },
    { key: "financial_institution", label: "Entidad financiera", kind: "text", placeholder: "Banco Agrario", missing: "Indica la entidad financiera." },
  ],
  humanitarian_kit: [
    { key: "contents", label: "Contenido", kind: "text", placeholder: "Mercado básico y kit de aseo", missing: "Indica el contenido del kit.", wide: true },
    amount("Valor estimado (COP)", true),
  ],
  other: [
    { key: "specification", label: "¿Qué apoyo entregaste?", summaryLabel: "Qué se entregó", kind: "text", maxLength: 80, placeholder: "Herramientas de cocina", missing: "Escribe qué apoyo entregaste.", hideInSummary: true, wide: true },
    { key: "description", label: "Descríbelo", summaryLabel: "Descripción", kind: "textarea", maxLength: 500, placeholder: "Estufa industrial de dos puestos y juego de ollas para el puesto de comidas", missing: "Describe el apoyo que entregaste.", wide: true },
    amount("Valor entregado (COP)", true),
    { key: "unit", label: "Unidad o cantidad", summaryLabel: "Unidad o cantidad", kind: "text", maxLength: 60, placeholder: "1 estufa y 6 ollas", optional: true, missing: "" },
  ],
};

/** El campo de valor del tipo (null si el valor se calcula, como en arriendo). */
export function amountField(type: DeliverySupportType | ""): DetailField | null {
  return (type && DETAIL_FIELDS[type]?.find((f) => f.kind === "amount")) || null;
}

/** Valor que se guarda: null si es en especie o si el campo opcional quedó vacío (nunca 0 en especie). */
export function amountToSave(draft: { inKind: boolean; amount: string }): number | null {
  if (draft.inKind) return null;
  const n = Number(digitsOnly(draft.amount));
  return n > 0 ? n : null;
}

export const TRANSFER_MEDIUM_LABELS: Record<string, string> = {
  bank: "Banco", digital_wallet: "Billetera digital", money_order: "Giro",
};

/** CC ****0101: nunca se muestra el número completo fuera del campo. */
export function maskDoc(docType: string, number: string): string {
  const digits = number.replace(/[^0-9A-Za-z]/g, "");
  return `${docType} ****${digits.slice(-4)}`;
}

export function digitsOnly(value: string): string {
  return value.replace(/\D/g, "");
}
