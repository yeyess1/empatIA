// Tablero público (Módulo 4). Solo cifras agregadas por comuna; los grupos pequeños llegan como «<10».

/** Cifra protegida: si `suppressed`, se muestra `display` («<10») y nunca el valor. */
export interface Metric {
  value: number | null;
  suppressed: boolean;
  display: string; // «360», «$ 422,9 millones», «<10»
}

export interface DashboardFilters {
  municipio?: string; // código DIVIPOLA (66001 = Pereira)
  entidad?: string;
  tipo?: string; // tipo de apoyo
  comuna?: string; // id de la comuna (solo con municipio)
}

export interface DashboardOption {
  value: string;
  label: string;
}

export interface DashboardBar {
  key: string;
  label: string;
  people: Metric;
  amount: Metric;
  /** Entregas en especie sin valor: no suman en `amount`, se cuentan aparte. */
  inKind?: Metric;
}

export interface ProgramBudget {
  id: string;
  name: string;
  entityName: string;
  budget: number | null;
  delivered: Metric;
  people: Metric;
  executedPct: number | null;
}

export interface ComunaRow {
  id: string;
  code: string; // código de la comuna en su municipio («01»)
  name: string;
  municipalityCode: string;
  municipalityName: string;
  peopleSupported: Metric;
  amount: Metric;
  registered: Metric;
  registeredWithoutSupport: Metric;
}

export interface Dashboard {
  summary: string; // «En Pereira se han apoyado 360 personas con $ 422,9 millones…»
  filters: DashboardFilters;
  /** Nombres de los filtros aplicados («Cali», «Alcaldía de Pereira»), aunque no tengan datos. */
  filterLabels: { municipio?: string; entidad?: string; comuna?: string };
  /** `entities`: solo las que operan en la ciudad/comuna elegida. `comunas`: las de la ciudad elegida. */
  options: {
    municipalities: DashboardOption[];
    entities: DashboardOption[];
    supportTypes: DashboardOption[];
    comunas: DashboardOption[];
  };
  indicators: {
    peopleSupported: Metric;
    moneyDelivered: Metric; // solo entregas con valor
    inKindDeliveries: Metric; // entregas en especie, contadas aparte
    registeredTotal: Metric;
    registeredFormal: Metric;
    registeredInformal: Metric;
    registeredWithoutSupport: Metric;
    duplicatesAvoided: Metric;
    attendedPct: number | null;
    attendedNote: string;
  };
  bySupportType: DashboardBar[];
  byEntity: DashboardBar[];
  programs: ProgramBudget[];
  comunas: ComunaRow[];
  privacyNote: string;
}

/* ---------- Mapa por comuna (GeoJSON en EPSG:4326) ---------- */

export type ComunaGeometry =
  | { type: "Polygon"; coordinates: number[][][] }
  | { type: "MultiPolygon"; coordinates: number[][][][] };

/** Una comuna del mapa. Los conteos protegidos («<10») llegan como null. */
export interface ComunaFeature {
  id: string;
  name: string;
  municipalityCode: string;
  municipalityName: string;
  geometry: ComunaGeometry;
  peopleSupported: number | null;
  amount: number | null;
  registered: number | null;
  registeredWithoutSupport: number | null;
  label: string; // «Centro: 51 personas apoyadas con $ 40,2 millones»
}

export interface ComunaMap {
  features: ComunaFeature[];
}
