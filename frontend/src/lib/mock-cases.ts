// Casos de ejemplo de la entidad (Módulo 2): solicitudes por revisar, alertas de duplicado y disputas.
// Cédulas siempre enmascaradas. Los relatos son textos realistas de comerciantes de Pereira.

import type { DisputeFile, DuplicateFile, KpiDetail, KpiKind, RequestFile } from "@/types/entity";

interface MockRequest {
  folio: string;
  doc: string;
  supportLabel: string;
  comuna: string;
  channelLabel: string;
  daysWaiting: number;
  business: string;
  modality: string;
  losses: string;
  range: string;
  narrative: string;
  previousSupport: boolean;
}

export const MOCK_REQUESTS: MockRequest[] = [
  { folio: "SOL-2026-000098", doc: "CC ****0101", supportLabel: "Capital de trabajo", comuna: "Cuba", channelLabel: "Chat", daysWaiting: 3, business: "Frutas picadas", modality: "Ambulante", losses: "Puesto o carrito, Mercancía", range: "Entre $1.000.000 y $3.000.000", narrative: "Se me cayó el carrito con la fruta cuando tembló. Perdí la mercancía de la semana y no he podido volver a salir a vender.", previousSupport: true },
  { folio: "SOL-2026-000104", doc: "CC ****0303", supportLabel: "Reposición de puesto", comuna: "Villavicente", channelLabel: "Formulario", daysWaiting: 2, business: "Minutos y dulces Luz Dary", modality: "Estacionario", losses: "Puesto o carrito", range: "Menos de $1.000.000", narrative: "El techo del pasaje cayó encima del puesto. Quedó partido y no tengo dónde poner las cosas.", previousSupport: false },
  { folio: "SOL-2026-000107", doc: "CE ****4471", supportLabel: "Auxilio de arriendo", comuna: "Centro", channelLabel: "Formulario", daysWaiting: 2, business: "Arepas La Venezolana", modality: "Semiestacionario", losses: "Herramientas, Ventas", range: "Entre $1.000.000 y $3.000.000", narrative: "El local donde guardaba la plancha quedó con grietas y lo cerraron. Necesito pagar otro sitio mientras arreglan.", previousSupport: false },
  { folio: "SOL-2026-000112", doc: "CC ****8820", supportLabel: "Capital de trabajo", comuna: "El Oso", channelLabel: "Chat", daysWaiting: 1, business: "Jugos Don Fabio", modality: "Ambulante", losses: "Mercancía, Clientela", range: "Menos de $1.000.000", narrative: "Se dañó la licuadora y la fruta. La gente dejó de pasar por la avenida porque la cerraron.", previousSupport: false },
  { folio: "SOL-2026-000119", doc: "PPT ****3390", supportLabel: "Mercado", comuna: "Consotá", channelLabel: "Formulario", daysWaiting: 0, business: "Ropa de segunda Yuli", modality: "Estacionario", losses: "Mercancía, Desplazamiento", range: "Entre $3.000.000 y $10.000.000", narrative: "La ropa quedó debajo del muro que se cayó. Nos tocó salir de la pieza y estamos donde una vecina.", previousSupport: false },
];

export const MOCK_REQUEST_TOTAL = 12;

export const REVIEW_CHECKLIST = [
  { code: "existed_before", label: "El negocio existía antes del sismo" },
  { code: "damage_visible", label: "El daño se ve en las fotos o en la visita" },
  { code: "data_match", label: "Los datos coinciden con el registro" },
];

export function mockRequestFile(folio: string): RequestFile | null {
  const r = MOCK_REQUESTS.find((x) => x.folio === folio);
  if (!r) return null;
  const created = new Date(Date.now() - r.daysWaiting * 86_400_000);
  return {
    folio: r.folio,
    doc: r.doc,
    statusLabel: "Recibida",
    supportLabel: r.supportLabel,
    programName: `Reactívate Pereira – ${r.supportLabel}`,
    suggestedAmount: r.supportLabel === "Mercado" ? 250_000 : 1_000_000,
    place: `Pereira · ${r.comuna}`,
    channelLabel: r.channelLabel,
    createdAt: created.toISOString(),
    daysWaiting: r.daysWaiting,
    business: [
      { label: "Negocio", value: r.business },
      { label: "Formalidad", value: "Informal" },
      { label: "Modalidad", value: r.modality },
      { label: "Qué perdió", value: r.losses },
      { label: "Pérdida estimada", value: r.range },
    ],
    checks: [
      { label: "Registrado como comerciante afectado", ok: true },
      { label: r.previousSupport ? "Ya recibió un apoyo de otro tipo" : "Sin apoyos previos", ok: !r.previousSupport },
      { label: "Sin otra solicitud abierta del mismo tipo", ok: true },
      { label: "Registro Único de Damnificados", ok: null },
    ],
    narrative: r.narrative,
    checklist: REVIEW_CHECKLIST,
  };
}

export const MOCK_DUPLICATES: DuplicateFile[] = [
  { id: "ALE-2026-000031", doc: "CC ****5521", supportLabel: "Transferencia", message: "Esta persona ya recibió este tipo de apoyo.", createdAt: "2026-12-11T09:20:00" },
  { id: "ALE-2026-000034", doc: "CC ****1187", supportLabel: "Mercado", message: "Esta persona ya recibió este tipo de apoyo.", createdAt: "2026-12-11T15:02:00" },
  { id: "ALE-2026-000036", doc: "CC ****9043", supportLabel: "Transferencia", message: "Esta persona ya recibió este tipo de apoyo.", createdAt: "2026-12-12T10:45:00" },
];

export const MOCK_DISPUTES: DisputeFile[] = [
  { id: "DIS-2026-000012", deliveryFolio: "ENT-2026-004987", doc: "CC ****0101", programName: "Transferencia solidaria Pereira", supportLabel: "Transferencia", amount: 300_000, deliveredAt: "2026-11-28", place: "Pereira · Cuba", receiptCode: "NQ-88412093", citizenComment: "Nunca me llegó la plata al Nequi.", statusLabel: "Sin respuesta", dueAt: "2026-12-16T23:59:00" },
  { id: "DIS-2026-000015", deliveryFolio: "ENT-2026-005102", doc: "CC ****7712", programName: "Mercados para comerciantes", supportLabel: "Mercado", amount: 250_000, deliveredAt: "2026-12-02", place: "Pereira · Boston", citizenComment: "El mercado lo recogió otra persona con mi nombre.", statusLabel: "Sin respuesta", dueAt: "2026-12-18T23:59:00" },
];

export const MOCK_KPI_DETAIL: Record<KpiKind, KpiDetail> = {
  entregas: {
    rows: [
      { label: "Transferencia", value: "620" },
      { label: "Capital de trabajo", value: "384" },
      { label: "Mercado", value: "236" },
    ],
    note: "Del 1 de octubre al 12 de diciembre de 2026.",
  },
  monto: {
    rows: [
      { label: "Reactívate Pereira – Capital de trabajo", value: "$ 480 millones" },
      { label: "Transferencia solidaria Pereira", value: "$ 310 millones" },
      { label: "Mercados para comerciantes", value: "$ 100 millones" },
    ],
  },
  programas: {
    rows: [
      { label: "Reactívate Pereira – Capital de trabajo", value: "1.500 cupos · hasta 31/03/2027" },
      { label: "Transferencia solidaria Pereira", value: "1.000 cupos · hasta 28/02/2027" },
      { label: "Mercados para comerciantes", value: "600 cupos · hasta 31/01/2027" },
    ],
  },
};
