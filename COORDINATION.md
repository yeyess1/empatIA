# COORDINATION.md

> Cada quien edita **solo su sección**. Coordinamos por tareas, no por archivos. Ver `CLAUDE.md` §4.

## Estado actual
| Persona / zona | Tarea en curso | ETA | Última actualización |
|---|---|---|---|
| Arquitecto | ✅ Entorno listo: Supabase+PostGIS, API en https://empatia-api.vercel.app (/health ok). Falta proyecto empatia-web | — | 2026-12-12 |
| Backend | — | — | — |
| Frontend | — | — | — |
| Producto | — | — | — |
| Data science | — | — | — |

## Pedidos entre zonas
<!-- - [ ] (de: frontend → backend) Endpoint GET /api/v1/tramites?bbox= — prioridad alta -->
- [ ] (de: Frank → backend) `request`: agregar `entity_id` **opcional** (FK a `entity`) y dejar `program_id` **opcional**, como ya está. **Cambió el 2026-12-13: antes este pedido los volvía obligatorios.** Una persona puede pedir un apoyo sin elegir programa ni entidad, y el sistema le muestra a cuáles puede acceder (decisión 13 de `docs/producto/07-decisiones.md`; RF-06, RF-18 y RF-19 del spec). Lo que hace falta:
  - **BD (migración 0004):** `UNIQUE (id, entity_id)` en `program`; FK compuesta `(program_id, entity_id) → program(id, entity_id)` (MATCH SIMPLE, así que no se valida si una de las dos es nula); `CHECK (program_id IS NULL OR entity_id IS NOT NULL)`, para que si hay programa haya también entidad y sea la suya. `request` tiene 1 fila y ya tiene programa: copiar su `entity_id` desde `program`.
  - **API:** quitar `program_id` de `REQUIRED_FIELDS` y permitir enviar sin programa (`services/requests.py`). La bandeja muestra a cada entidad sus solicitudes y además las que no tienen entidad y que sus programas abiertos pueden cubrir (municipio del negocio, tipo de apoyo y cupos). Al **aprobar** se fijan `program_id` y `entity_id`, porque los cupos cuentan desde `approved` y `delivery.program_id` es obligatorio.
- [ ] (de: Frank → frontend) Vista 1.3 (solicitar): elegir programa deja de ser obligatorio. En el paso 2 se muestran los programas a los que la persona puede acceder, más la opción «No sé cuál, que me asignen», que deja el programa vacío. La constancia sin programa dice «La revisará una entidad con programas abiertos en tu ciudad». Depende del pedido anterior a backend.
- [ ] (de: Frank → backend) `batch`: agregar `file_format` (`csv` | `xlsx`, nulo si el lote llega por API o MCP) para saber en qué formato se cargó cada lote (Flujo 8; RF-16 del spec).
- [ ] (de: Frank → backend) `seed_catalogs.py`: cambiar «Corales» por «El Rocío» en la lista de comunas de Pereira. La fuente oficial (Comunas Acuerdo No. 3) tiene El Rocío y no Corales. **Ya se corrigió en Supabase por MCP (2026-12-13)**: la comuna `cbdf12bb…` (code 19) se renombró a El Rocío con su polígono oficial (782 vértices, sin solapes), se rehízo `municipality.geom` de Pereira (36,6 km²) y se reubicaron sus 15 comerciantes sintéticos. Falta solo el seed, para que una nueva siembra no lo revierta; `make comunas-reales` ya la empareja sola por nombre.
- [ ] (de: Frank → backend) `GET /municipios?con_geometria=true` envía las comunas sin simplificar (≈1,56 MB). Simplificar igual que el tablero (`ST_SimplifyPreserveTopology` 0,0003°, 5 decimales) si el mapa lo va a usar.
- [ ] (de: Frank → backend) Barrio: la bandeja filtra por barrio (Flujo 3, paso 2), pero `productive_unit` no tiene barrio y `delivery.neighborhood` está vacío en las 1.035 entregas sintéticas. Agregar barrio al registro y llenarlo en el seed.

## ⚠️ Breaking changes del contrato API
<!-- - HH:MM backend: renombrado `nombre` → `name` en /api/v1/sedes -->

## Decisiones rápidas (el detalle va en docs/arquitectura.md)
<!-- - HH:MM: usamos MapLibre en vez de Leaflet (arquitecto) -->

## Bloqueos
<!-- - HH:MM frontend: sin datos de municipios → usando mock -->
