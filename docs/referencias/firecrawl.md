# Referencia: Firecrawl (patrocinador)

> Documentado por si se necesita. **No hay integración decidida.** Si un reto requiere recolectar datos de la web, el `data-scientist` parte de aquí en lugar de escribir un scraper propio.
> Datos a dic-2026; verificar en https://www.firecrawl.dev/pricing y https://docs.firecrawl.dev antes de usar.

## Qué es
API que convierte sitios web en datos listos para LLM (markdown limpio o JSON estructurado). Maneja JavaScript, paginación y PDFs.

## Servicios
| Servicio | Qué hace | Costo (créditos) |
|---|---|---|
| **Scrape** | Una URL → markdown / HTML / JSON estructurado | 1 por página |
| **Batch scrape** | Lista de URLs en un solo trabajo | 1 por página |
| **Crawl** | Recorre un sitio o sección completa y devuelve todas las páginas | 1 por página |
| **Map** | Lista todas las URLs de un sitio sin descargarlas (para elegir qué scrapear) | 1 por llamada |
| **Search** | Búsqueda web + contenido extraído de los resultados | 2 por cada 10 resultados |
| **Agent** (antes Extract) | Pedido en lenguaje natural → datos estructurados navegando el sitio ("todas las sedes con dirección y horario") | Variable · 5 ejecuciones/día gratis |
| **Interact** | Acciones previas a la extracción: clics, formularios, scroll | Variable |
| **Monitor** | Vigila páginas y avisa cambios | Variable |
| **Parse** | Documentos (PDF, etc.) → texto estructurado | Variable |

## Plan gratuito
- **1.000 créditos/mes**, sin tarjeta; no se acumulan.
- Rate limits: **10 req/min** en Scrape, Map y Search; **2 req/min** en Crawl, Agent e Interact.
- Preguntar a los organizadores si el patrocinador da créditos de hackatón.

## Casos de uso posibles en GovTech
| Caso | Servicios | Notas |
|---|---|---|
| Base de conocimiento del chatbot desde portales oficiales (trámites, FAQ, normativa) | Map → Batch scrape / Crawl | Precargar en Supabase; citar URL de la fuente |
| Datos estructurados con ubicación (sedes, puntos de atención) para el mapa | Agent o Scrape con schema JSON | Luego geocodificar y guardar en EPSG:4326 |
| Normativa en PDF (decretos, resoluciones) | Parse / Scrape de PDF | El chatbot cita artículo y documento |
| Búsqueda en vivo de fuentes oficiales desde el chatbot | Search limitado a `site:gov.co` | **Solo como respaldo**, con caché en BD y respuesta alternativa si falla |
| Vigilancia de cambios normativos | Monitor | Mejor como argumento de escalabilidad en el pitch que como feature |

## Reglas si se usa
- **Fuera del camino crítico en vivo**: recolectar en local (`backend/scripts/ingest/`), guardar en BD; la app publicada lee de la BD. El jurado prueba la app sin nosotros: una API externa caída o sin créditos no puede romper el flujo principal.
- Presupuesto: ≤ 150 créditos en pruebas/simulacro; guardar siempre el resultado crudo para no volver a pagar el mismo scrape.
- `FIRECRAWL_API_KEY` solo en `.env` (y nombre en `.env.example`). SDK Python: `firecrawl-py` (en `requirements-dev.txt` si solo se usa en scripts).
- Respetar términos de uso y `robots.txt` de los portales; registrar fuente y fecha de cada dato en `docs/producto/04-datos.md`.
