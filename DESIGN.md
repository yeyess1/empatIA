# DESIGN.md · Sistema visual «Constancia»

> Dueño: frontend. Fuente: `docs/producto/02-solucion.md` § Identidad visual.
> **No se usó `ui-ux-pro-max`**: la skill no está instalada en esta máquina (`~/.claude/skills/ui-ux-pro-max` no existe; el preflight lo marca). Se aplicó el *fallback* de `frontend/AGENTS.md` §0 con la identidad que ya define la especificación.

EmpatIA se siente como un acta o un recibo foliado con sello: sobria, institucional y verificable, sin el azul típico de Gobierno. Mensaje: «esto quedó registrado y es confiable».

## Tokens (únicos en `frontend/src/app/globals.css`)

| Token | Hex | Uso | Contraste |
|---|---|---|---|
| `background` | #F6F4EE | Fondo crema | — |
| `surface` | #FFFFFF | Comprobantes (tarjetas) | — |
| `border` | #DCD7CC | Contorno de tarjetas | decorativo |
| `divider` | #EAE6DC | Líneas internas | decorativo |
| `field` | #8F897D | Borde de campos | 3,5:1 sobre blanco (≥ 3:1 para controles) |
| `foreground` | #181A1F | Todo el texto | 15,8:1 sobre crema |
| `muted` | #5A5F69 | Texto secundario | 5,8:1 sobre crema |
| `primary` | #1F3A52 | Botones, enlaces, logo, foco | 10,7:1 sobre crema (blanco sobre pizarra: 11,8:1) |
| `seal` | #8C2D19 | **Solo** sellos | 7,6:1 sobre crema |
| `success` | #28734F | Recibido | 5,2:1 sobre crema |
| `warning` | #8A5A00 | Pendientes y alertas | 5,4:1 sobre crema |
| `danger` | #B42318 | Errores de formulario | 6,0:1 sobre crema |

Contrastes calculados con la fórmula WCAG 2.1 (luminancia relativa); todo texto cumple AA (4,5:1). Queda verificado el pendiente de la spec sobre verde y lacre.

Regla 60-30-10: crema de fondo, blanco en comprobantes y pizarra solo en acciones. El lacre aparece únicamente en el componente `Seal`.

## Tipografía (IBM Plex autoalojada)

| Familia | Peso | Uso | Clase |
|---|---|---|---|
| Plex Sans | 400 / 600 | Interfaz, 17 px base (`text-base`) | `font-sans` (por defecto) |
| Plex Serif | 600 | Logo y títulos institucionales | `font-serif` |
| Plex Mono | 400 + `tabular-nums` | Folios, cédulas, fechas y montos | `.tabular` |

- Archivos en `frontend/src/fonts/`, cargados con `next/font/local` y `display: swap`. Solo Sans se precarga.
- Recortados con fontTools a los caracteres del español, sin *hinting* y solo con `tnum`: las 4 fuentes pesan 32 KB (antes 82 KB). Licencia OFL 1.1 junto a los archivos.

## Componentes (`frontend/src/components/ui/`)

| Componente | Para qué |
|---|---|
| `Receipt` / `ReceiptRow` | Comprobante: tarjeta blanca con folio en Mono arriba a la derecha |
| `Seal` | Sello lacre: «Constancia emitida · Verificado», «Entregado», «Reporte cerrado» |
| `Status` | Estado = ícono + palabra: Recibido (check, verde), En proceso (reloj, pizarra), No se va a entregar (círculo con línea, grafito), En disputa (triángulo, ámbar) |
| `Timeline` | Línea de tiempo de la solicitud (● hecho · ○ pendiente) |
| `Button` / `ButtonLink` | Variantes `primary`, `secondary`, `quiet`, `danger`; alto mínimo 48 px; estado `pending` |
| `Field`, `Input`, `Select`, `Textarea` | Etiqueta, ayuda y error enlazados con `aria-describedby` |
| `DateSelect` | Fecha en 3 listas (día, mes, año): sin calendario nativo |
| `Choice` | Casilla u opción grande; toda la tarjeta es tocable |
| `Steps` | «Paso 2 de 3 · Qué te pasó» + barra segmentada |
| `Notice` | Vacío, error amable con reintento o cargando |

## Reglas

- Móvil primero: comerciante a 360 px (columna `max-w-md`); entidad pensada para 1440 px, con barra lateral en escritorio y menú en móvil.
- Zonas táctiles de **48 px** (`min-h-touch`), más que los 44 px de AGENTS.md, porque la spec lo pide.
- Íconos `lucide-react` siempre acompañados de una palabra; los íconos son `aria-hidden`.
- Foco visible: contorno pizarra de 3 px.
- Textura de papel rayado solo con CSS y solo desde 768 px; se apaga con `prefers-reduced-data`.
- Animaciones mínimas (entrada del sello); todas se apagan con `prefers-reduced-motion`.
- Cédula siempre enmascarada en Mono: `CC ****0101` (`maskDocument`).
- Montos con `formatMoney` (es-CO): `$ 1.000.000`.
- Lenguaje en «tú», frases cortas, sin tecnicismos.

## Datos y gráficos del tablero (`/tablero`)

Colores validados con el validador de paletas de la skill `dataviz` (no se eligieron a ojo). Viven en `globals.css`.

| Token | Hex | Uso | Validación |
|---|---|---|---|
| `viz-seq-1…5` | #8fb9e0 → #18456a | Mapa coroplético por comuna (5 clases, un solo tono pizarra) | Luminosidad monótona (saltos de ≈ 0,1 en OKLab); paso claro 2,06:1 sobre blanco |
| `viz-data` | #2a6da4 | Serie única: barras, medidores, 1.ª parte de la barra segmentada | Texto blanco encima 5,5:1 |
| `viz-data-2` | #ca8837 | 2.ª parte de la barra segmentada | Texto grafito encima 5,9:1 |
| `viz-track` | #dbeaf8 | Riel de los medidores y fila elegida en la tabla | Mismo tono, muy claro; solo fondo, nunca dato |
| `viz-empty` | #eae6dc | Comuna con menos de 10 personas (cifra protegida) | Neutro, con leyenda propia |
| `viz-cat-1…5` | #2a6da4, #ca8837, #883352, #39c3ae, #aa9df1 | Torta por entidad: un color fijo por entidad | Todos los pares: ΔE 10,3 (daltonismo) y 19,6 (visión normal) |

- El color sigue a la entidad, nunca a su puesto: al filtrar, una entidad conserva su color.
- Arena, verde agua y lavanda quedan bajo 3:1 contra el blanco: la leyenda siempre escribe nombre, cifra y porcentaje.
- Una sola cifra protagonista por vista (personas apoyadas), en Plex Sans; Mono solo en columnas que se alinean.
- Todo gráfico tiene su equivalente legible sin el gráfico: tabla por comuna, leyenda con cifras o etiqueta en la punta.
- Mapas en SVG propio, sin librerías: comunas oficiales (`public/data/comunas.geojson`) y departamentos de Natural Earth, dominio público (`public/data/colombia.geojson`). Las cifras del mapa son las de `/tablero`; los límites se piden una vez por visita.

## Peso de la primera pantalla del comerciante (`/`)

Medido sobre `next build` + `next start`, comprimido con brotli como lo sirve Vercel:

| | KB |
|---|---|
| HTML | 5,7 |
| JS (124,5 son React + Next.js, el mínimo del framework) | 128,2 |
| CSS | 4,1 |
| Fuentes (las 4, cota superior) | 31,8 |
| **Total** | **≈ 170** |

La meta de la spec es < 150 KB. **Decisión (2026-12-12, frontend):** para este prototipo se deja de lado el límite y se conserva IBM Plex. Si se retoma, la opción más directa es usar fuentes del sistema en las vistas del comerciante (≈ 138 KB).
