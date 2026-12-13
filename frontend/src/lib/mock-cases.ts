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
  /** Sin valor = «received» (por revisar). */
  status?: "in_review" | "approved";
}

export const MOCK_REQUESTS: MockRequest[] = [
  { folio: "SOL-2026-000098", doc: "CC ****0101", supportLabel: "Capital de trabajo", comuna: "Cuba", channelLabel: "Chat", daysWaiting: 3, business: "Frutas picadas", modality: "Ambulante", losses: "Puesto o carrito, Mercancía", range: "Entre $1.000.000 y $3.000.000", narrative: "Se me cayó el carrito con la fruta cuando tembló. Perdí la mercancía de la semana y no he podido volver a salir a vender.", previousSupport: true },
  { folio: "SOL-2026-000104", doc: "CC ****0303", supportLabel: "Reposición de puesto", comuna: "Villavicente", channelLabel: "Formulario", daysWaiting: 2, business: "Minutos y dulces Luz Dary", modality: "Estacionario", losses: "Puesto o carrito", range: "Menos de $1.000.000", narrative: "El techo del pasaje cayó encima del puesto. Quedó partido y no tengo dónde poner las cosas.", previousSupport: false },
  { folio: "SOL-2026-000107", doc: "CE ****4471", supportLabel: "Auxilio de arriendo", comuna: "Centro", channelLabel: "Formulario", daysWaiting: 2, business: "Arepas La Venezolana", modality: "Semiestacionario", losses: "Herramientas, Ventas", range: "Entre $1.000.000 y $3.000.000", narrative: "El local donde guardaba la plancha quedó con grietas y lo cerraron. Necesito pagar otro sitio mientras arreglan.", previousSupport: false },
  { folio: "SOL-2026-000112", doc: "CC ****8820", supportLabel: "Capital de trabajo", comuna: "El Oso", channelLabel: "Chat", daysWaiting: 1, business: "Jugos Don Fabio", modality: "Ambulante", losses: "Mercancía, Clientela", range: "Menos de $1.000.000", narrative: "Se dañó la licuadora y la fruta. La gente dejó de pasar por la avenida porque la cerraron.", previousSupport: false },
  { folio: "SOL-2026-000119", doc: "PPT ****3390", supportLabel: "Mercado", comuna: "Consotá", channelLabel: "Formulario", daysWaiting: 0, business: "Ropa de segunda Yuli", modality: "Estacionario", losses: "Mercancía, Desplazamiento", range: "Entre $3.000.000 y $10.000.000", narrative: "La ropa quedó debajo del muro que se cayó. Nos tocó salir de la pieza y estamos donde una vecina.", previousSupport: false },
  { folio: "SOL-2026-000121", doc: "CC ****6614", supportLabel: "Capital de trabajo", comuna: "San Joaquín", channelLabel: "Gestor en campo", daysWaiting: 0, business: "Empanadas Doña Gloria", modality: "Estacionario", losses: "Herramientas, Mercancía", range: "Menos de $1.000.000", narrative: "Se cayó la vitrina y se partió la freidora. Sigo vendiendo poquito con una olla prestada.", previousSupport: false },
  { folio: "SOL-2026-000125", doc: "CC ****2290", supportLabel: "Kit de reactivación", comuna: "Boston", channelLabel: "Formulario", daysWaiting: 0, business: "Tinto y aromáticas", modality: "Ambulante", losses: "Herramientas", range: "Menos de $1.000.000", narrative: "Se me rompieron los termos y la carretilla. Necesito con qué volver a arrancar.", previousSupport: false },
  { folio: "SOL-2026-000126", doc: "CC ****7351", supportLabel: "Auxilio de arriendo", comuna: "Olímpica", channelLabel: "Chat", daysWaiting: 0, business: "Miscelánea El Ahorro", modality: "Estacionario", losses: "Puesto o local", range: "Entre $3.000.000 y $10.000.000", narrative: "El dueño cerró el local porque quedó con grietas. Tengo la mercancía en cajas en la casa.", previousSupport: false },
  { folio: "SOL-2026-000128", doc: "CC ****4408", supportLabel: "Mercado", comuna: "Villasantana", channelLabel: "Formulario", daysWaiting: 0, business: "Venta de mango biche", modality: "Ambulante", losses: "Ventas", range: "Menos de $1.000.000", narrative: "Las ventas bajaron casi a nada porque cerraron el parque. Tengo tres hijos en la casa.", previousSupport: false },
  { folio: "SOL-2026-000129", doc: "CC ****1933", supportLabel: "Reposición de puesto", comuna: "Centro", channelLabel: "Gestor en campo", daysWaiting: 0, business: "Lustrabotas Don Héctor", modality: "Semiestacionario", losses: "Puesto o carrito", range: "Menos de $1.000.000", narrative: "La silla y el cajón quedaron debajo de los escombros del andén.", previousSupport: false },
  { folio: "SOL-2026-000131", doc: "CC ****5076", supportLabel: "Capital de trabajo", comuna: "Ferrocarril", channelLabel: "Chat", daysWaiting: 0, business: "Arepas de choclo", modality: "Ambulante", losses: "Mercancía", range: "Menos de $1.000.000", narrative: "Se me perdió el maíz y el queso de la semana. Necesito plata para surtir otra vez.", previousSupport: false },
  // Ya decididas o en revisión: salen en la Bandeja con otro filtro, no en «Necesitan tu atención».
  { folio: "SOL-2026-000087", doc: "CC ****3145", supportLabel: "Capital de trabajo", comuna: "Cuba", channelLabel: "Formulario", daysWaiting: 6, business: "Salpicón La 30", modality: "Estacionario", losses: "Mercancía, Herramientas", range: "Entre $1.000.000 y $3.000.000", narrative: "Se cayó la nevera y se perdió toda la fruta.", previousSupport: false, status: "in_review" },
  { folio: "SOL-2026-000079", doc: "CC ****8862", supportLabel: "Mercado", comuna: "Boston", channelLabel: "Chat", daysWaiting: 8, business: "Chance y minutos", modality: "Estacionario", losses: "Ventas", range: "Menos de $1.000.000", narrative: "Desde el sismo casi nadie pasa por la cuadra.", previousSupport: false, status: "approved" },
  { folio: "SOL-2026-000072", doc: "CC ****2754", supportLabel: "Reposición de puesto", comuna: "Centro", channelLabel: "Formulario", daysWaiting: 9, business: "Libros usados", modality: "Estacionario", losses: "Puesto o local, Mercancía", range: "Entre $1.000.000 y $3.000.000", narrative: "El puesto de lámina se dobló y se mojaron los libros.", previousSupport: false, status: "approved" },
];

/** Solicitudes por revisar (estado «Recibida»). */
export const MOCK_REQUEST_TOTAL = MOCK_REQUESTS.filter((r) => !r.status).length;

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
    statusLabel: r.status === "in_review" ? "En revisión" : r.status === "approved" ? "Aprobada" : "Recibida",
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

/** Plazo de las disputas de ejemplo: N días hábiles desde hoy, para que la demo siempre muestre días restantes. */
function dueIn(businessDays: number): string {
  const d = new Date();
  let left = businessDays;
  while (left > 0) {
    d.setDate(d.getDate() + 1);
    if (d.getDay() !== 0 && d.getDay() !== 6) left -= 1;
  }
  return `${d.toISOString().slice(0, 10)}T23:59:00`;
}

export const MOCK_DISPUTES: DisputeFile[] = [
  { id: "DIS-2026-000012", deliveryFolio: "ENT-2026-004987", doc: "CC ****0101", programName: "Transferencia solidaria Pereira", supportLabel: "Transferencia", amount: 300_000, deliveredAt: "2026-11-28", place: "Pereira · Cuba", receiptCode: "NQ-88412093", citizenComment: "Nunca me llegó la plata al Nequi.", statusLabel: "Sin respuesta", dueAt: dueIn(1) },
  { id: "DIS-2026-000015", deliveryFolio: "ENT-2026-005102", doc: "CC ****7712", programName: "Mercados para comerciantes", supportLabel: "Mercado", amount: 250_000, deliveredAt: "2026-12-02", place: "Pereira · Boston", citizenComment: "El mercado lo recogió otra persona con mi nombre.", statusLabel: "Sin respuesta", dueAt: dueIn(4) },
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
