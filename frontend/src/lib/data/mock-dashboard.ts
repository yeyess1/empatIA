// Tablero de ejemplo (modo mock). Cifras sintéticas de Pereira, Manizales y Cali, ya agregadas por comuna.

import type { Dashboard, DashboardBar, DashboardFilters, Metric } from "@/types/dashboard";

const K = 10; // grupos con menos de 10 personas se muestran como «<10»

const people = (n: number): Metric =>
  n > 0 && n < K ? { value: null, suppressed: true, display: "<10" } : { value: n, suppressed: false, display: String(n) };

function money(n: number, guard: number): Metric {
  if (guard > 0 && guard < K) return { value: null, suppressed: true, display: "<10" };
  const m = n / 1_000_000;
  return { value: n, suppressed: false, display: `$ ${m.toLocaleString("es-CO", { maximumFractionDigits: 1 })} millones` };
}

const MUNICIPALITIES = [
  { value: "66001", label: "Pereira" },
  { value: "17001", label: "Manizales" },
  { value: "76001", label: "Cali" },
];
const ENTITIES = [
  { value: "alcaldia-pereira", label: "Alcaldía de Pereira" },
  { value: "fundacion-ejemplo", label: "Fundación Ejemplo" },
  { value: "fundacion-z", label: "Fundación Z" },
];
const TYPES = [
  { value: "working_capital", label: "Capital de trabajo" },
  { value: "transfer", label: "Transferencia" },
  { value: "humanitarian_kit", label: "Kit humanitario" },
];

// [entidad, tipo, personas, monto (solo entregas con valor), entregas en especie (sin valor, no suman)]
const ROWS: [string, string, number, number, number][] = [
  ["alcaldia-pereira", "working_capital", 286, 286_000_000, 0],
  ["alcaldia-pereira", "humanitarian_kit", 44, 8_000_000, 12],
  ["fundacion-ejemplo", "transfer", 70, 35_000_000, 0],
  ["fundacion-ejemplo", "working_capital", 37, 18_500_000, 0],
  ["fundacion-z", "transfer", 6, 6_000_000, 0],
];

const inKind = (n: number): Metric => people(n);

const COMUNAS: [string, number][] = [
  ["Centro", 22], ["Boston", 19], ["Cuba", 31], ["Villa Santana", 27], ["El Oso", 8], ["Universidad", 15],
];

function bars(keyIndex: 0 | 1, options: { value: string; label: string }[], rows: typeof ROWS): DashboardBar[] {
  return options
    .map(({ value, label }) => {
      const match = rows.filter((r) => r[keyIndex] === value);
      const n = match.reduce((a, r) => a + r[2], 0);
      return { key: value, label, people: people(n), amount: money(match.reduce((a, r) => a + r[3], 0), n), inKind: inKind(match.reduce((a, r) => a + r[4], 0)) };
    })
    .filter((b) => b.people.suppressed || (b.people.value ?? 0) > 0);
}

export function mockDashboard(filters: DashboardFilters): Dashboard {
  const rows = ROWS.filter((r) => (!filters.entidad || r[0] === filters.entidad) && (!filters.tipo || r[1] === filters.tipo));
  const total = rows.reduce((a, r) => a + r[2], 0);
  const amount = rows.reduce((a, r) => a + r[3], 0);
  const inKindTotal = rows.reduce((a, r) => a + r[4], 0);
  const share = total / ROWS.reduce((a, r) => a + r[2], 0);
  const city = MUNICIPALITIES.find((m) => m.value === (filters.municipio ?? "66001"))?.label ?? "Pereira";
  const amountMetric = money(amount, total);
  return {
    summary: `En ${city} se han apoyado ${people(total).display} personas con ${amountMetric.display}${inKindTotal >= K ? ` y ${inKindTotal} entregas en especie` : ""}. 91 comerciantes registrados aún no reciben apoyo.`,
    filters,
    options: { municipalities: MUNICIPALITIES, entities: ENTITIES, supportTypes: TYPES },
    indicators: {
      peopleSupported: people(total),
      moneyDelivered: amountMetric,
      inKindDeliveries: inKind(inKindTotal),
      registeredFormal: people(76),
      registeredInformal: people(224),
      registeredWithoutSupport: people(91),
      duplicatesAvoided: people(Math.round(14 * share)),
      attendedPct: null,
      attendedNote: "Sin datos RUD: aún no hay un censo oficial de afectados para calcular este porcentaje.",
    },
    bySupportType: bars(1, TYPES, rows),
    byEntity: bars(0, ENTITIES, rows),
    programs: [
      { id: "p1", name: "Reactívate Pereira – Capital de trabajo", entityName: "Alcaldía de Pereira", budget: 1_500_000_000, delivered: money(286_000_000, 286), people: people(286), executedPct: 19.1 },
      { id: "p2", name: "Kit humanitario de emergencia Pereira", entityName: "Alcaldía de Pereira", budget: 350_000_000, delivered: money(8_000_000, 44), people: people(44), executedPct: 3.1 },
    ],
    comunas: COMUNAS.map(([name, n], i) => ({
      id: `c${i}`,
      name,
      municipalityName: city,
      peopleSupported: people(Math.round(n * share)),
      amount: money(Math.round(n * share) * 1_000_000, Math.round(n * share)),
      registered: people(n - 4),
      registeredWithoutSupport: people(Math.round(n / 3)),
    })),
    privacyNote:
      "Solo mostramos cifras agregadas por comuna. Los grupos con menos de 10 personas aparecen como «<10» para que nadie pueda ser identificado.",
  };
}
