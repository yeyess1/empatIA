"use client";

import { useEffect, useState, type FormEvent } from "react";
import { ExternalLink, MapPin, RotateCw, Sparkles } from "lucide-react";
import { EntityPageHeader } from "@/components/features/entity/EntityPageHeader";
import { Button } from "@/components/ui/Button";
import { describedBy, Field, Input, Select } from "@/components/ui/Field";
import { Notice } from "@/components/ui/Notice";
import { formatNumber } from "@/lib/format";
import type { EntitySession } from "@/types/entity";
import {
  MAX_PRESENTIAL_POINTS,
  type MunicipalityProps,
  type PointFeature,
  type PresentialDepartment,
  type PresentialPlan,
  type ServicePointProps,
} from "@/types/presential";
import { PresentialMap, pointColor } from "./PresentialMap";

type Load = { status: "loading" } | { status: "error" } | { status: "ready"; departments: PresentialDepartment[] };
type Run = { status: "idle" } | { status: "running" } | { status: "error"; message: string } | { status: "done"; plan: PresentialPlan };

/** «VALLE DEL CAUCA» → «Valle del Cauca» para mostrar; el valor enviado conserva el de la fuente. */
function titleCase(name: string): string {
  const lower = new Set(["de", "del", "la", "las", "los", "y"]);
  return name
    .toLowerCase()
    .split(" ")
    .map((w, i) => (i > 0 && lower.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(" ");
}

const plural = (n: number, one: string, many: string) => `${formatNumber(n)} ${n === 1 ? one : many}`;

const km = (v: number) => `${v.toLocaleString("es-CO", { maximumFractionDigits: 1 })} km`;

export function PresentialView({ session }: { session: EntitySession }) {
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [department, setDepartment] = useState("");
  const [points, setPoints] = useState("3");
  const [error, setError] = useState<string>();
  const [run, setRun] = useState<Run>({ status: "idle" });

  useEffect(() => {
    let active = true;
    import("@/lib/data")
      .then(({ repo }) => repo.getPresentialDepartments())
      .then((departments) => {
        if (!active) return;
        setLoad({ status: "ready", departments });
        setDepartment((d) => d || departments[0]?.department_name || "");
      })
      .catch(() => active && setLoad({ status: "error" }));
    return () => {
      active = false;
    };
  }, [attempt]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const k = Number(points);
    if (!Number.isInteger(k) || k < 1 || k > MAX_PRESENTIAL_POINTS) {
      setError(`Escribe un número entero entre 1 y ${MAX_PRESENTIAL_POINTS}.`);
      return;
    }
    setError(undefined);
    setRun({ status: "running" });
    try {
      const { repo } = await import("@/lib/data");
      setRun({ status: "done", plan: await repo.optimizePresentialPoints(department, k) });
    } catch (err) {
      setRun({ status: "error", message: err instanceof Error ? err.message : "No pudimos calcular los puntos." });
    }
  }

  const selected = load.status === "ready" ? load.departments.find((d) => d.department_name === department) : undefined;

  return (
    <>
      <EntityPageHeader session={session} section="Atención presencial" />
      <div className="mb-6 max-w-3xl">
        <h2 className="flex items-center gap-2 text-xl font-semibold">
          <Sparkles aria-hidden className="size-5 text-primary" />
          Puntos de atención presencial sugeridos
        </h2>
        <p className="mt-1 text-muted">
          Donde no hay internet, la gente no puede pedir su apoyo en la app. Con la encuesta TIC del MinTIC tras el sismo y las
          solicitudes nuevas, el modelo propone dónde poner puntos presenciales para que el recorrido total sea el menor posible.
          Allí se llenan las solicitudes en papel o Excel y luego se suben con «Cargar archivo».
        </p>
      </div>

      {load.status === "loading" && <Notice tone="loading" title="Cargando los municipios con problemas de conectividad…" />}
      {load.status === "error" && (
        <Notice
          tone="error"
          title="No pudimos cargar los departamentos"
          action={<Button variant="secondary" onClick={() => { setLoad({ status: "loading" }); setAttempt((n) => n + 1); }} icon={<RotateCw aria-hidden className="size-5" />}>Intentar de nuevo</Button>}
        />
      )}

      {load.status === "ready" && (
        <form onSubmit={onSubmit} noValidate className="grid max-w-3xl gap-4 rounded-xl border border-border bg-surface p-4 sm:grid-cols-[1fr_12rem_auto] sm:items-start">
          <Field
            id="departamento"
            label="Departamento"
            hint={selected && `${plural(selected.municipalities, "municipio", "municipios")} con ${plural(selected.mentions, "reporte", "reportes")} de problemas TIC`}
          >
            <Select id="departamento" value={department} onChange={(e) => { setDepartment(e.target.value); setRun({ status: "idle" }); }} aria-describedby={describedBy("departamento", selected)}>
              {load.departments.map((d) => (
                <option key={d.department_name} value={d.department_name}>{titleCase(d.department_name)}</option>
              ))}
            </Select>
          </Field>
          <Field id="puntos" label="Puntos disponibles" hint={`Entre 1 y ${MAX_PRESENTIAL_POINTS}`} error={error}>
            <Input
              id="puntos"
              type="number"
              inputMode="numeric"
              min={1}
              max={MAX_PRESENTIAL_POINTS}
              step={1}
              value={points}
              onChange={(e) => setPoints(e.target.value)}
              aria-invalid={error ? true : undefined}
              aria-describedby={describedBy("puntos", true, error)}
            />
          </Field>
          <Button type="submit" className="sm:mt-8" disabled={run.status === "running"} icon={<MapPin aria-hidden className="size-5" />}>
            {run.status === "running" ? "Calculando…" : "Calcular puntos"}
          </Button>
        </form>
      )}

      <div className="mt-6" aria-live="polite">
        {run.status === "running" && <Notice tone="loading" title="Optimizando la ubicación de los puntos…" />}
        {run.status === "error" && <Notice tone="error" title="No pudimos calcular los puntos">{run.message}</Notice>}
        {run.status === "done" && <PlanResult plan={run.plan} />}
      </div>
    </>
  );
}

function PlanResult({ plan }: { plan: PresentialPlan }) {
  const { summary } = plan;
  const points = plan.features.filter((f): f is PointFeature<ServicePointProps> => f.properties.kind === "service_point");
  const towns = plan.features.filter((f): f is PointFeature<MunicipalityProps> => f.properties.kind === "municipality");

  return (
    <section aria-labelledby="resultado-titulo" className="flex flex-col gap-6">
      <h2 id="resultado-titulo" className="sr-only">Resultado</h2>
      {summary.points_used < summary.points_requested && (
        <Notice title={`Se usan ${summary.points_used} puntos`}>
          {titleCase(summary.department_name)} tiene {summary.municipalities} municipios con problemas TIC: no hace falta más de un punto por municipio.
        </Notice>
      )}
      <dl className="grid gap-3 sm:grid-cols-3">
        <Stat label="Distancia media ponderada" value={km(summary.weighted_mean_distance_km)} />
        <Stat label="Con un solo punto en la capital" value={km(summary.baseline_weighted_mean_distance_km)} />
        <Stat label="Menos recorrido para la gente" value={`${summary.improvement_pct.toLocaleString("es-CO", { maximumFractionDigits: 1 })} %`} />
      </dl>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <PresentialMap plan={plan} />
        <ol className="flex flex-col gap-3">
          {points.map((p) => {
            const [lon, lat] = p.geometry.coordinates;
            const served = towns.filter((t) => t.properties.assigned_rank === p.properties.rank).sort((a, b) => b.properties.weight - a.properties.weight);
            return (
              <li key={p.properties.rank} className="rounded-xl border border-border bg-surface p-4">
                <div className="flex items-start gap-3">
                  <span aria-hidden className="tabular grid size-8 shrink-0 place-items-center rounded-full font-semibold text-white" style={{ background: pointColor(p.properties.rank) }}>
                    {p.properties.rank}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">Punto {p.properties.rank} · cerca de {titleCase(p.properties.nearest_municipality_name)}</p>
                    <p className="tabular text-sm text-muted">{lat.toFixed(5)}, {lon.toFixed(5)}</p>
                    <p className="mt-1 text-sm">
                      Atiende {plural(p.properties.municipalities_served, "municipio", "municipios")} · {plural(p.properties.mentions_served, "reporte TIC", "reportes TIC")} · {plural(p.properties.new_requests_served, "solicitud nueva", "solicitudes nuevas")}.
                      Distancia media {km(p.properties.weighted_mean_distance_km)}, máxima {km(p.properties.max_distance_km)}.
                    </p>
                    <details className="mt-1 text-sm">
                      <summary className="min-h-touch cursor-pointer content-center font-semibold text-primary">Municipios que atiende</summary>
                      <ul className="mt-1 flex flex-col gap-0.5 text-muted">
                        {served.map((t) => (
                          <li key={t.properties.divipola_code}>{titleCase(t.properties.municipality_name)} · {km(t.properties.distance_km)}</li>
                        ))}
                      </ul>
                    </details>
                    <a
                      href={`https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=13/${lat}/${lon}`}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-1 inline-flex min-h-touch items-center gap-1.5 text-sm font-semibold text-primary underline-offset-4 hover:underline"
                    >
                      Ver en el mapa <ExternalLink aria-hidden className="size-4" />
                      <span className="sr-only">(se abre en otra pestaña)</span>
                    </a>
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      </div>

      <p className="text-sm text-muted">
        Método: {summary.method}. Peso de cada municipio: {Math.round(summary.weights.mentions * 100)} % reportes de problemas TIC
        (encuesta MinTIC a entidades, datos.gov.co) y {Math.round(summary.weights.new_requests * 100)} % solicitudes nuevas en EmpatIA.
        Es una sugerencia: confirma el sitio (salón comunal, alcaldía, colegio) antes de anunciarlo.
      </p>
    </section>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-border bg-surface p-4">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="tabular mt-1 text-2xl font-semibold">{value}</dd>
    </div>
  );
}
