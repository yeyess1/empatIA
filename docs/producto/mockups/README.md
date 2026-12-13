# Mockups de las vistas (Figma)

Guía visual de cada vista de EmpatIA. **La especificación manda:** si un mockup y `docs/producto/02-solucion.md` no coinciden (textos, campos, pasos, reglas), se construye lo que dice la especificación y la diferencia se anota en `COORDINATION.md`.

## Cómo se usan
- Los agentes de frontend construyen cada vista con **su mockup + su sección de `02-solucion.md`** + la identidad visual (concepto Constancia: crema `#F6F4EE`, pizarra `#1F3A52`, sello lacre `#8C2D19`, IBM Plex Sans/Serif/Mono, íconos Lucide siempre con palabra).
- Los PNG son referencia de **composición y estilo**, no de píxel exacto. Los requisitos de la spec (celular primero a 360 px, < 150 KB en la primera pantalla del comerciante, botones de 48 px, estados con ícono + palabra) mandan sobre el mockup.
- `figma-make/` (opcional) guarda el código exportado de Figma Make **solo como referencia de estilo**. No se copia al frontend Next.js: se reconstruye con los componentes del proyecto.

## Nombres
Un PNG por vista, con el número de la spec: `1.1-inicio.png`, `1.2-mi-espacio.png`, `1.3-solicitar.png`, `1.4-constancia.png`, `1.5-registro.png`, `chat.png`, `2.1-login-entidad.png`, `2.3-inicio-entidad.png`, …

| Vista (spec) | Archivo actual | Nombre sugerido |
|---|---|---|
| 1.1 Inicio | `Inicio.png` | `1.1-inicio.png` |
| 1.2 Mi espacio | `mi_espacio.png` | `1.2-mi-espacio.png` |
| 1.3 Solicitar un apoyo | `Solicitar_un_apoyo.png` | `1.3-solicitar.png` |
| Chat asistido | `chat_ayuda.png` | `chat.png` |

Ojo: los mockups de 1.1 y 1.3 son anteriores a `07-decisiones.md` (falta el botón «Registrarme» en 1.1; en 1.3 el paso 1 ahora es elegir el negocio registrado y las fotos son *Could*). En esos puntos manda la spec.
