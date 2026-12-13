// Catálogos de la solicitud y del registro. El servidor rechaza valores fuera de catálogo (spec · Chat).

import type { City, Loss, LossRange, Modality, ReportKind, SupportType, Trade } from "@/types";

export const LOSS_OPTIONS: { value: Loss; label: string }[] = [
  { value: "puesto", label: "Puesto o local" },
  { value: "mercancia", label: "Mercancía" },
  { value: "ventas", label: "Ventas" },
  { value: "herramientas", label: "Herramientas" },
  { value: "clientela", label: "Clientela" },
  { value: "desplazado", label: "Me sacaron de mi zona" },
];

/** En la solicitud (Vista 1.3) se usan los cuatro del mockup; el registro usa la lista completa. */
export const REQUEST_LOSSES: Loss[] = ["puesto", "mercancia", "ventas", "herramientas"];

export const SUPPORT_OPTIONS: { value: SupportType; label: string; description: string }[] = [
  { value: "transferencia", label: "Transferencia", description: "Dinero para gastos urgentes" },
  { value: "capital_trabajo", label: "Capital de trabajo", description: "Para volver a surtir tu negocio" },
  { value: "reposicion_puesto", label: "Reposición de puesto", description: "Para reparar o cambiar tu puesto" },
];

export const TRADE_OPTIONS: { value: Trade; label: string }[] = [
  { value: "jugos", label: "Jugos" },
  { value: "frutas", label: "Frutas" },
  { value: "comidas", label: "Comidas" },
  { value: "minutos", label: "Minutos" },
  { value: "ropa", label: "Ropa" },
  { value: "otro", label: "Otro" },
];

export const MODALITY_OPTIONS: { value: Modality; label: string; description: string }[] = [
  { value: "ambulante", label: "Ambulante", description: "Me muevo con el carrito o la mercancía" },
  { value: "estacionario", label: "Estacionario", description: "Siempre en el mismo lugar" },
  { value: "semiestacionario", label: "Semiestacionario", description: "Monto y desmonto en el mismo sitio" },
];

export const LOSS_RANGE_OPTIONS: { value: LossRange; label: string }[] = [
  { value: "menos_1m", label: "Menos de $ 1.000.000" },
  { value: "1m_3m", label: "Entre $ 1.000.000 y $ 3.000.000" },
  { value: "3m_10m", label: "Entre $ 3.000.000 y $ 10.000.000" },
  { value: "mas_10m", label: "Más de $ 10.000.000" },
];

export const CITIES: City[] = ["Pereira", "Manizales", "Cali"];

export const COMUNAS: Record<City, string[]> = {
  Pereira: [
    "Centro", "Boston", "Consotá", "Cuba", "Del Café", "El Jardín", "El Oso", "El Poblado", "El Rocío",
    "Ferrocarril", "Olímpica", "Oriente", "Perla del Otún", "Río Otún", "San Joaquín", "San Nicolás",
    "Universidad", "Villa Santana", "Villavicencio",
  ],
  Manizales: [
    "Atardeceres", "Ciudadela del Norte", "Cumanday", "Ecoturístico Cerro de Oro", "La Estación",
    "La Fuente", "La Macarena", "Palogrande", "San José", "Tesorito", "Universitaria",
  ],
  Cali: Array.from({ length: 22 }, (_, i) => `Comuna ${i + 1}`),
};

export const REPORT_KIND_OPTIONS: { value: ReportKind; label: string; description: string }[] = [
  { value: "no_recibido", label: "No recibí un apoyo", description: "Aparece entregado o aprobado, pero no me llegó" },
  { value: "recibio_menos", label: "Recibí menos de lo acordado", description: "Me entregaron un monto o ayuda incompleta" },
  { value: "cobro", label: "Me cobraron por el apoyo", description: "Me pidieron plata para inscribirme o recibirlo" },
  { value: "intermediario", label: "Intermediario o tramitador", description: "Alguien se quedó con parte de la ayuda" },
  { value: "politico", label: "Condicionamiento político", description: "Me pidieron votos o apoyo a una campaña" },
  { value: "no_afectados", label: "Entrega a no afectados", description: "Entregaron ayudas a personas sin negocio afectado" },
  { value: "discriminacion", label: "Maltrato o discriminación", description: "Me negaron atención o me trataron mal" },
  { value: "otro", label: "Otra irregularidad", description: "Otro problema con un trámite o entrega" },
];

export function reportKindLabel(value: ReportKind): string {
  return REPORT_KIND_OPTIONS.find((o) => o.value === value)?.label ?? value;
}

export function lossLabel(value: Loss): string {
  return LOSS_OPTIONS.find((o) => o.value === value)?.label ?? value;
}

export function modalityLabel(value?: Modality): string {
  return MODALITY_OPTIONS.find((o) => o.value === value)?.label ?? "Informal";
}
