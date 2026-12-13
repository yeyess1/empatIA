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
  name: string;
  municipalityName: string;
  peopleSupported: Metric;
  amount: Metric;
  registered: Metric;
  registeredWithoutSupport: Metric;
}

export interface Dashboard {
  summary: string; // «En Pereira se han apoyado 360 personas con $ 422,9 millones…»
  filters: DashboardFilters;
  options: { municipalities: DashboardOption[]; entities: DashboardOption[]; supportTypes: DashboardOption[] };
  indicators: {
    peopleSupported: Metric;
    moneyDelivered: Metric; // solo entregas con valor
    inKindDeliveries: Metric; // entregas en especie, contadas aparte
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
