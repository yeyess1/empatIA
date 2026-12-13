import type { EntitySession } from "@/types/entity";

/** Encabezado de la entidad: ruta, entidad (y a nombre de quién actúa) y la persona responsable. */
export function EntityPageHeader({ session, section = "Inicio" }: { session: EntitySession; section?: string }) {
  return (
    <div className="mb-6">
      <p className="tabular text-xs tracking-widest text-muted uppercase">{section} / Entidades</p>
      <h1 className="mt-1 font-serif text-2xl font-semibold lg:text-3xl">
        {session.entityName}
        {session.onBehalfOf && <span> · {session.onBehalfOf}</span>}
      </h1>
      <p className="text-muted">
        {session.userName} · {session.role}
      </p>
    </div>
  );
}
