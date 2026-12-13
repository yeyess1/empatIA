# COORDINATION.md

> Cada quien edita **solo su sección**. Coordinamos por tareas, no por archivos. Ver `CLAUDE.md` §4.

## Estado actual
| Persona / zona | Tarea en curso | ETA | Última actualización |
|---|---|---|---|
| Arquitecto | ✅ Entorno listo: Supabase+PostGIS, API en https://empatia-api.vercel.app (/health ok). Falta proyecto empatia-web | — | 2026-12-12 |
| Backend | — | — | — |
| Frontend | ✅ Vistas 1.1–1.5, chat (vista con datos fijos), 2.1, 2.3 y 2.4 en rama `fernanda_front`, con datos de ejemplo (`NEXT_PUBLIC_DATA_SOURCE=mock`). Sin push | — | 2026-12-12 |
| Producto | — | — | — |
| Data science | — | — | — |

## Pedidos entre zonas
<!-- - [ ] (de: frontend → backend) Endpoint GET /api/v1/tramites?bbox= — prioridad alta -->

## ⚠️ Breaking changes del contrato API
<!-- - HH:MM backend: renombrado `nombre` → `name` en /api/v1/sedes -->

## Decisiones rápidas (el detalle va en docs/arquitectura.md)
<!-- - HH:MM: usamos MapLibre en vez de Leaflet (arquitecto) -->

### Frontend · diferencias entre mockups y spec (manda la spec)
- 1.1 Inicio: el mockup no trae «Llenar el formulario», «Que me guíen (chat)», «Tengo un código» ni «Reportar algo irregular»; se construyeron según la spec. Se agregó «Probar con datos de ejemplo (María)» para el jurado.
- 1.3 Solicitar: 3 pasos (negocio, qué te pasó + relato, contacto y autorización); sin pruebas fotográficas (Could). Antes del paso 1 se confirma la identidad.
- 1.2 Mi espacio: el botón «Chat» va junto a «Ver cómo se usan los recursos» (como el boceto de la spec), no flotando, para no tapar la línea de tiempo.
- 2.1 Login: el mockup no tiene los accesos de demostración; se agregaron (spec: indispensables).
- 2.3 Inicio: se agregó «Tu convenio vence en 14 días» (spec). «Registrar entrega», «Solicitudes» y «Alertas» aparecen como «Pronto».
- 2.4 Carga masiva: la plantilla es CSV (separador ;, con BOM), no Excel con listas desplegables.
- Chat: Paso 0 funcional con texto fijo; la conversación es de ejemplo. La lógica del asistente va en otra rama (data-scientist, `src/components/features/chat/`).

## Bloqueos
<!-- - HH:MM frontend: sin datos de municipios → usando mock -->
- 2026-12-12 frontend: `contracts/openapi.json` solo publica /health → las vistas usan mocks tipados. `src/lib/data/api-repository.ts` ya apunta a los endpoints de la spec (/consulta, /registro, /solicitudes, /reportes, /lotes…) con formas supuestas; ajustar cuando backend exporte el contrato. Pedido a backend: endpoints del Módulo 1 y POST /lotes.
