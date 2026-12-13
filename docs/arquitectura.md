# Arquitectura

> Dueño: arquitecto. Decisiones técnicas que cruzan zonas.

## Diagrama general

## Decisiones
| # | Decisión | Motivo | Fecha/hora |
|---|---|---|---|
| 1 | Backend FastAPI + Supabase (Postgres/PostGIS) | Mínimos requisitos técnicos, geodatos | |
| 2 | Frontend Next.js | | |
| 3 | Publicación en **Vercel** (front + back serverless, Hobby) + Supabase free | Jurado prueba la URL solo; sin presupuesto; no se suspende | 2026-12-10 |
| 4 | Render free + ping como respaldo si Vercel falla en el simulacro | Servidor persistente sin cambios de código | 2026-12-10 |
| 5 | Backend serverless: transaction pooler, sin estado en memoria, deps livianas | Límites de Vercel (ver backend/AGENTS.md §13) | 2026-12-10 |
| 6 | Keep-alive diario a `/health` (GitHub Actions) | Supabase free pausa tras ~7 días inactivo; el jurado evalúa después | 2026-12-10 |
| 7 | Firecrawl documentado, sin integración decidida | Patrocinador; usar solo si el reto lo requiere | 2026-12-10 |
| 8 | **Chatbot: bucle del LLM en Next.js** (route handler + AI SDK, UI con AI Elements + Streamdown); herramientas llaman a FastAPI | Streaming/UI nativos, proveedor intercambiable con 1 línea, backend Python queda para datos/geo/ML | 2026-12-10 |
| 9 | **Base legal por entrega** (`legal_basis` + soporte), validada en el backend: públicas por función legal (Ley 1581 art. 10) informando finalidad; privadas con autorización del titular o convenio | Ley 1581; sin esto una fundación registraría datos sin base legal | 2026-12-11 |
