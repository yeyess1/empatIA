// Tablero de ejemplo (modo mock). Cifras sintéticas de Pereira, Manizales y Cali, ya agregadas por comuna,
// sobre las 52 comunas reales (mismos id y nombres que la base de datos). Aplica la misma regla que la API:
// todo grupo con menos de 10 personas sale como «<10» y su monto también se oculta.

import type {
  ComunaFeature,
  ComunaGeometry,
  ComunaMap,
  ComunaRow,
  Dashboard,
  DashboardBar,
  DashboardFilters,
  Metric,
} from "@/types/dashboard";
import { COMUNAS } from "./mock-comunas";

const K = 10;

const visible = (n: number) => n >= K;

const people = (n: number): Metric =>
  visible(n) ? { value: n, suppressed: false, display: n.toLocaleString("es-CO") } : { value: null, suppressed: true, display: "<10" };

function money(n: number, guard: number): Metric {
  if (!visible(guard)) return { value: null, suppressed: true, display: "<10" };
  const m = n / 1_000_000;
  return { value: n, suppressed: false, display: `$ ${m.toLocaleString("es-CO", { maximumFractionDigits: 1 })} millones` };
}

const MUNICIPALITIES = [
  { value: "17001", label: "Manizales" },
  { value: "66001", label: "Pereira" },
  { value: "76001", label: "Cali" },
];
const ENTITIES = [
  { value: "alcaldia-pereira", label: "Alcaldía de Pereira" },
  { value: "alcaldia-manizales", label: "Alcaldía de Manizales" },
  { value: "alcaldia-cali", label: "Alcaldía de Santiago de Cali" },
  { value: "fundacion-ejemplo", label: "Fundación Ejemplo" },
  { value: "fundacion-z", label: "Fundación Z" },
];
const TYPES = [
  { value: "transfer", label: "Transferencia" },
  { value: "working_capital", label: "Capital de trabajo" },
  { value: "rent", label: "Arriendo" },
  { value: "repair", label: "Reparación" },
  { value: "humanitarian_kit", label: "Kit humanitario" },
];

// [municipio, entidad, tipo, personas, monto]
type Row = [string, string, string, number, number];
const ROWS: Row[] = [
  ["66001", "alcaldia-pereira", "working_capital", 286, 286_000_000],
  ["66001", "alcaldia-pereira", "humanitarian_kit", 44, 11_000_000],
  ["66001", "fundacion-ejemplo", "transfer", 70, 35_000_000],
  ["66001", "fundacion-ejemplo", "working_capital", 37, 18_500_000],
  ["66001", "fundacion-z", "working_capital", 81, 32_400_000],
  ["66001", "fundacion-z", "transfer", 6, 3_000_000],
  ["17001", "alcaldia-manizales", "rent", 183, 68_200_000],
  ["76001", "alcaldia-cali", "repair", 281, 849_000_000],
];

// Comerciantes registrados por ciudad: [formales, informales, sin ningún apoyo]
const REGISTERED: Record<string, [number, number, number]> = {
  "66001": [76, 224, 91],
  "17001": [41, 132, 58],
  "76001": [67, 210, 117],
};

const PROGRAMS = [
  { id: "p1", muni: "66001", entity: "alcaldia-pereira", type: "working_capital", name: "Reactívate Pereira – Capital de trabajo", budget: 1_500_000_000 },
  { id: "p2", muni: "66001", entity: "alcaldia-pereira", type: "humanitarian_kit", name: "Kit humanitario de emergencia Pereira", budget: 350_000_000 },
  { id: "p3", muni: "66001", entity: "fundacion-ejemplo", type: "transfer", name: "Fundación Ejemplo – Transferencia solidaria Pereira", budget: 400_000_000 },
  { id: "p4", muni: "66001", entity: "fundacion-z", type: "working_capital", name: "Fundación Z – Apoyo económico a comerciantes", budget: 250_000_000 },
  { id: "p5", muni: "17001", entity: "alcaldia-manizales", type: "rent", name: "Auxilio de arriendo Manizales", budget: 600_000_000 },
  { id: "p6", muni: "76001", entity: "alcaldia-cali", type: "repair", name: "Cali Reactiva – Reparación de locales", budget: 900_000_000 },
];

const label = (options: { value: string; label: string }[], value?: string) => options.find((o) => o.value === value)?.label;

/** Peso estable por comuna (0,7 a 1,3) para repartir los totales de su ciudad sin azar. */
function weight(id: string, salt: number): number {
  let h = salt;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return 0.7 + (h % 61) / 100;
}

/** Reparte `total` entre las comunas según sus pesos, sin perder unidades por redondeo. */
function split(total: number, weights: number[]): number[] {
  const sum = weights.reduce((a, w) => a + w, 0) || 1;
  const raw = weights.map((w) => (total * w) / sum);
  const out = raw.map(Math.floor);
  let rest = total - out.reduce((a, n) => a + n, 0);
  const order = raw.map((r, i) => [r - Math.floor(r), i] as const).sort((a, b) => b[0] - a[0]);
  for (const [, i] of order) {
    if (rest-- <= 0) break;
    out[i] += 1;
  }
  return out;
}

function bars(keyIndex: 1 | 2, options: { value: string; label: string }[], rows: Row[]): DashboardBar[] {
  const total = (value: string) => rows.filter((r) => r[keyIndex] === value).reduce((a, r) => a + r[3], 0);
  return options
    .filter(({ value }) => total(value) > 0)
    .sort((a, b) => total(b.value) - total(a.value))
    .map(({ value, label: name }) => {
      const n = total(value);
      const amount = rows.filter((r) => r[keyIndex] === value).reduce((a, r) => a + r[4], 0);
      return { key: value, label: name, people: people(n), amount: money(amount, n) };
    });
}

/** Comunas del alcance con sus cifras crudas (antes de proteger). */
function comunaStats(filters: DashboardFilters, rows: Row[]) {
  const cities = filters.municipio ? [filters.municipio] : Object.keys(REGISTERED);
  return cities.flatMap((muni) => {
    const list = COMUNAS.filter((c) => c[1] === muni);
    const cityRows = rows.filter((r) => r[0] === muni);
    const ppl = split(cityRows.reduce((a, r) => a + r[3], 0), list.map((c) => weight(c[0], 1)));
    const amt = split(cityRows.reduce((a, r) => a + r[4], 0) / 100_000, list.map((c) => weight(c[0], 1))).map((n) => n * 100_000);
    const [formal, informal, gap] = REGISTERED[muni];
    const reg = split(formal + informal, list.map((c) => weight(c[0], 2)));
    const gaps = split(gap, list.map((c) => weight(c[0], 3)));
    return list.map(([id, municipalityCode, code, name], i) => ({
      id,
      code,
      name,
      municipalityCode,
      municipalityName: label(MUNICIPALITIES, municipalityCode) ?? "",
      people: ppl[i],
      amount: amt[i],
      registered: reg[i],
      gap: gaps[i],
    }));
  });
}

/** «Comuna 2» antes que «Comuna 10». */
const natural = (a: string, b: string) => a.localeCompare(b, "es", { numeric: true });

/** Igual que la API: una entidad opera en la ciudad si entrega allí o tiene un programa que la cubre. */
function entitiesFor(municipio?: string) {
  if (!municipio) return ENTITIES;
  return ENTITIES.filter(
    (e) => ROWS.some((r) => r[0] === municipio && r[1] === e.value) || PROGRAMS.some((p) => p.muni === municipio && p.entity === e.value),
  );
}

export function mockDashboard(filters: DashboardFilters): Dashboard {
  const cityRows = ROWS.filter(
    (r) =>
      (!filters.municipio || r[0] === filters.municipio) &&
      (!filters.entidad || r[1] === filters.entidad) &&
      (!filters.tipo || r[2] === filters.tipo),
  );
  const cities = filters.municipio ? [filters.municipio] : Object.keys(REGISTERED);
  // La tabla y el mapa siempre muestran toda la ciudad; la comuna elegida solo acota las cifras de arriba.
  const stats = comunaStats(filters, cityRows);
  const picked = filters.comuna ? stats.find((c) => c.id === filters.comuna) : undefined;
  const cityPeople = cityRows.reduce((a, r) => a + r[3], 0);
  // Con comuna, cada grupo (tipo, entidad, programa) se reparte según el peso de la comuna en su ciudad.
  const share = picked ? picked.people / (cityPeople || 1) : 1;
  const rows: Row[] = picked
    ? cityRows.map(([m, e, t, n, amt]) => [m, e, t, Math.round(n * share), Math.round((amt * share) / 100_000) * 100_000])
    : cityRows;

  const total = picked ? picked.people : cityPeople;
  const amount = picked ? picked.amount : cityRows.reduce((a, r) => a + r[4], 0);
  const [cityFormal, cityInformal, cityGap] = cities.reduce(
    (acc, m) => acc.map((v, i) => v + REGISTERED[m][i]) as [number, number, number],
    [0, 0, 0] as [number, number, number],
  );
  const regShare = picked ? picked.registered / (cityFormal + cityInformal || 1) : 1;
  const formal = Math.round(cityFormal * regShare);
  const informal = picked ? picked.registered - formal : cityInformal;
  const gap = picked ? picked.gap : cityGap;
  const dupShare = total / (ROWS.filter((r) => cities.includes(r[0])).reduce((a, r) => a + r[3], 0) || 1);

  const city = filters.municipio ? label(MUNICIPALITIES, filters.municipio) : undefined;
  const place = picked
    ? `${picked.name.toLowerCase().startsWith("comuna") ? `En la ${picked.name}` : `En la comuna ${picked.name}`} de ${city}`
    : city
      ? `En ${city}`
      : "En Pereira, Manizales y Cali";
  const amountMetric = money(amount, total);

  const comunas: ComunaRow[] = stats.map((c) => ({
    id: c.id,
    code: c.code,
    name: c.name,
    municipalityCode: c.municipalityCode,
    municipalityName: c.municipalityName,
    peopleSupported: people(c.people),
    amount: money(c.amount, c.people),
    registered: people(c.registered),
    registeredWithoutSupport: people(c.gap),
  }));

  const programs = PROGRAMS.filter(
    (p) => cities.includes(p.muni) && (!filters.entidad || p.entity === filters.entidad) && (!filters.tipo || p.type === filters.tipo),
  ).map((p) => {
    const match = rows.filter((r) => r[1] === p.entity && r[2] === p.type && r[0] === p.muni);
    const n = match.reduce((a, r) => a + r[3], 0);
    const delivered = match.reduce((a, r) => a + r[4], 0);
    return {
      id: p.id,
      name: p.name,
      entityName: label(ENTITIES, p.entity) ?? "",
      budget: p.budget,
      delivered: money(delivered, n),
      people: people(n),
      executedPct: visible(n) ? Math.round((delivered * 1000) / p.budget) / 10 : null,
    };
  });

  const peopleMetric = people(total);
  return {
    summary: peopleMetric.suppressed
      ? `${place} se han apoyado menos de 10 personas con estos filtros.`
      : `${place} se han apoyado ${peopleMetric.display} personas con ${amountMetric.display}.` +
        (visible(gap) ? ` ${gap.toLocaleString("es-CO")} comerciantes registrados aún no reciben apoyo.` : ""),
    filters,
    filterLabels: { municipio: city, entidad: label(ENTITIES, filters.entidad), comuna: picked?.name },
    options: {
      municipalities: MUNICIPALITIES,
      entities: entitiesFor(filters.municipio),
      supportTypes: TYPES,
      comunas: filters.municipio
        ? COMUNAS.filter((c) => c[1] === filters.municipio)
            .map(([id, , , name]) => ({ value: id, label: name }))
            .sort((a, b) => natural(a.label, b.label))
        : [],
    },
    indicators: {
      peopleSupported: peopleMetric,
      moneyDelivered: amountMetric,
      registeredTotal: people(formal + informal),
      inKindDeliveries: people(0),
      registeredFormal: people(formal),
      registeredInformal: people(informal),
      registeredWithoutSupport: people(gap),
      duplicatesAvoided: people(Math.round(14 * dupShare)),
      attendedPct: null,
      attendedNote: "Sin datos RUD: aún no hay un censo oficial de afectados para calcular este porcentaje.",
    },
    bySupportType: bars(2, TYPES, rows),
    byEntity: bars(1, ENTITIES, rows),
    programs,
    comunas,
    privacyNote:
      "Solo mostramos cifras agregadas por comuna. Los grupos con menos de 10 personas aparecen como «<10» para que nadie pueda ser identificado.",
  };
}

interface SnapshotFeature {
  geometry: ComunaGeometry;
  properties: { comuna_id: string; municipality_code: string };
}

/** Polígonos oficiales (public/data/comunas.geojson) con las cifras de ejemplo. Se descarga solo al abrir el mapa. */
export async function mockDashboardMap(filters: DashboardFilters): Promise<ComunaMap> {
  const response = await fetch("/data/comunas.geojson");
  if (!response.ok) throw new Error("No se pudo cargar el mapa de comunas");
  const snapshot = (await response.json()) as { features: SnapshotFeature[] };
  // El mapa no se acota por comuna (es el contexto de la ciudad): mismas cifras que la tabla.
  const rows = new Map(mockDashboard(filters).comunas.map((c) => [c.id, c]));
  const features: ComunaFeature[] = [];
  for (const f of snapshot.features) {
    const c = rows.get(f.properties.comuna_id);
    if (!c) continue;
    features.push({
      id: c.id,
      name: c.name,
      municipalityCode: c.municipalityCode,
      municipalityName: c.municipalityName,
      geometry: f.geometry,
      peopleSupported: c.peopleSupported.value,
      amount: c.amount.value,
      registered: c.registered.value,
      registeredWithoutSupport: c.registeredWithoutSupport.value,
      label: c.peopleSupported.suppressed
        ? `${c.name}: menos de 10 personas apoyadas`
        : `${c.name}: ${c.peopleSupported.display} personas apoyadas con ${c.amount.display}`,
    });
  }
  return { features };
}
