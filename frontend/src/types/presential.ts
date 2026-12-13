// Puntos de atención presencial sugeridos (modelo Weber multi-punto del backend).
// Sigue el contrato GeoJSON de GET /api/v1/atencion-presencial/departamentos y POST /atencion-presencial/optimizar.

export interface PresentialDepartment {
  department_name: string;
  municipalities: number;
  mentions: number;
}

export interface ServicePointProps {
  kind: "service_point";
  rank: number;
  nearest_municipality_code: string;
  nearest_municipality_name: string;
  municipalities_served: number;
  mentions_served: number;
  new_requests_served: number;
  weight_served: number;
  weighted_mean_distance_km: number;
  max_distance_km: number;
}

export interface MunicipalityProps {
  kind: "municipality";
  divipola_code: string;
  municipality_name: string;
  mentions: number;
  new_requests: number;
  weight: number;
  assigned_rank: number;
  distance_km: number;
}

export interface PointFeature<P> {
  type: "Feature";
  geometry: { type: "Point"; coordinates: [number, number] };
  properties: P;
}

export interface PresentialSummary {
  department_name: string;
  points_requested: number;
  points_used: number;
  municipalities: number;
  total_mentions: number;
  total_new_requests: number;
  objective_weighted_km: number;
  weighted_mean_distance_km: number;
  baseline_weighted_mean_distance_km: number;
  improvement_pct: number;
  iterations: number;
  method: string;
  weights: { mentions: number; new_requests: number };
}

export interface PresentialPlan {
  type: "FeatureCollection";
  features: (PointFeature<ServicePointProps> | PointFeature<MunicipalityProps>)[];
  summary: PresentialSummary;
}

export const MAX_PRESENTIAL_POINTS = 10;
