# 07 · Decisiones de producto (sesión del 2026-12-12)

> Decisiones del arquitecto al contrastar el reto oficial
> (https://hack.usecroma.com/retos/apoyos-que-se-pueden-seguir) con el documento de producto EmpatIA (`02-solucion.md`).
> **Ya están aplicadas en `02-solucion.md` y `03-flujos-demo.md`.** Este archivo deja el registro de qué se decidió y por qué.
> El pitch se define al final, con el MVP listo.

## Decisiones frente al documento EmpatIA original

| # | Tema | Decisión | Dónde quedó |
|---|---|---|---|
| 1 | Registro del comerciante | **Registro único independiente.** Persona (identidad) separada de unidad productiva (negocio). Se puede consultar sin registrarse; para solicitar hay que estar registrado; registrarse no obliga a solicitar | 02 · Vista 1.5, Vista 1.1 · Flujo 2 |
| 2 | Formal e informal | Formal: NIT o RUT, matrícula y dirección del local. Informal: cédula, oficio y modalidad (ambulante, estacionario o semiestacionario) | 02 · Vista 1.5 |
| 3 | Ubicación | **Comuna** obligatoria. Punto de referencia georreferenciable del ambulante: *Could* | 02 · Vista 1.5 |
| 4 | Quién llena el registro | El comerciante o un gestor en campo. No cambia el diseño: los campos son los mismos | 02 · Vista 1.5 |
| 5 | Privacidad | **3 capas**: bóveda cifrada (AES-GCM en la API), capa operativa seudonimizada (HMAC) y capa pública agregada (k ≥ 10). Reidentificación solo para el propio ciudadano, la entidad sobre sus beneficiarios y el ente de control con motivo obligatorio y bitácora, un registro a la vez | 02 · Privacidad, Modelo de datos · Flujo 6 paso 6 |
| 6 | Tablero público | Un solo tablero, público, sin sesión y pensado para celular. Público por **comuna**; entidad con barrio de lo suyo; ente de control con todo | 02 · Módulo 4 · Flujo 7 |
| 7 | Geografía | **Solo Pereira, Manizales y Cali.** Municipios aledaños si el tiempo alcanza | 02 · Arquitectura |
| 8 | Integración | **CSV → API REST → MCP**, sobre el mismo núcleo. El CSV es lo primero y carga los sintéticos. Las cédulas llegan en claro por TLS y el HMAC lo calcula EmpatIA. El MCP mínimo cubre la ingesta de apoyos por CSV y la revisión de solicitudes. Lo detalla `backend-api-builder` | 02 · Vista 2.4b, Orden de construcción · Flujo 8 Must |
| 9 | Pruebas fotográficas | *Could*, al final si alcanza el tiempo | 02 · Vista 1.3 · Flujos 2 y 3 |
| 10 | Chat asistido | **Núcleo del MVP** por la rúbrica. Se hace con **LangChain** para explicabilidad y trazabilidad (`traza_chat`) | 02 · Chat asistido, Stack |
| 11 | Entidades | Precargadas, pero **con todos sus datos** (NIT, convenio, Ruta A o B y alcance). El formulario de registro de entidad es *Could* | 02 · Orden de construcción |
| 12 | Datos | No se usan las cifras de datos.gov.co, DANE ni cámaras de comercio. Si no hay fuente útil, todo sale de **Faker** con la región. Se mantienen las capas geográficas y la capa satelital de Cali | 02 · Módulo 4 |

## Decisiones posteriores

| # | Fecha | Tema | Decisión | Dónde quedó |
|---|---|---|---|---|
| 13 | 2026-12-13 | Solicitud sin programa | **El programa y la entidad son opcionales en la solicitud.** La persona puede elegir uno de los programas abiertos a los que tiene acceso (municipio, comuna, tipo de apoyo y cupos) o no elegir ninguno. Una solicitud sin programa la ven las entidades cuyos programas abiertos la pueden cubrir, y queda ligada al programa y a la entidad cuando una de ellas la aprueba. Motivo: el comerciante no conoce la oferta de cada entidad, y es justo el dolor de la desarticulación | Spec básico · CU-C03, CU-E04, RF-06, RF-18, RF-19 · Pedidos en `COORDINATION.md` |

## Se mantiene sin cambios
- No se construye WhatsApp: solo web liviana. Se menciona en el pitch.
- El módulo satelital sigue como está: opción A como base y B como experimento con hora límite.
- Los criterios reales del jurado (Impacto público 30 %, Solución técnica 25 %, Innovación 20 %, Viabilidad 15 %, Pitch 10 %) y el video de 1 a 1,5 min.

## Pendiente
1. Decidir dónde corre el agente LangChain: FastAPI (Python) o LangChain.js en Next.js. Va en `docs/arquitectura.md`.
2. ¿El ente de control ve en el mapa los puntos de referencia, o solo la comuna? Solo aplica si el punto de referencia (*Could*) entra.
3. ¿Se incluye «Quién consultó mis datos» en la consulta ciudadana? Por ahora queda fuera del MVP.
4. Montos públicos: solo se suprimen los grupos de menos de 10. El riesgo de despejar un grupo restando totales queda anotado como conocido.
5. Revisar `04-datos.md` para dejar las cifras del DANE solo como contexto del pitch.
