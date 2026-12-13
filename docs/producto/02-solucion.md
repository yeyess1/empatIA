# 02 · Solución: EmpatIA (documento de producto)

> Fuente de verdad del **qué**. Convertido de `EmpatIA.docx` el 12/12/2026. Reemplaza el borrador anterior de `02-solucion.md`.
> **Ajustado el 12/12/2026 con las decisiones del arquitecto** (resumen y motivos en `07-decisiones.md`): registro del comerciante, privacidad en 3 capas con reidentificación auditada, tablero público por comuna, integración CSV → API → MCP, chat con LangChain y pruebas fotográficas como *Could*.
> **Mockups:** cada vista tiene su guía visual en `docs/producto/mockups/` (PNG de Figma). El frontend construye cada vista con su mockup + esta especificación; **si no coinciden, manda esta especificación**.

12/12/2026 · Fer

## Resumen

EmpatIA es un registro único y verificable de los apoyos entregados a vendedores y comerciantes afectados por el sismo del 10 de agosto de 2026 en Pereira, Manizales y Cali. Une en un solo lugar quién recibió qué apoyo, de qué entidad y dónde, y permite que el propio ciudadano confirme o dispute lo registrado a su nombre.

**Reto:** "Apoyos que se pueden seguir" (MinTIC), GovTech Hackathon 2026. [Ver reto](https://hack.usecroma.com/retos/apoyos-que-se-pueden-seguir).

**Problema que resuelve:**

- Cada ciudad y cada entidad lleva sus propios listados, y la oferta de alcaldías, Nación y privados no se conecta.

- Algunas personas reciben apoyos duplicados y otras no reciben nada.

- Los recursos públicos no se pueden rastrear ni verificar.

- Muchos vendedores tienen pocas habilidades digitales, lo que les impide inscribirse o denunciar.

**Qué es EmpatIA:**

- Un **registro único de comerciantes**, formales e informales, con su negocio, su comuna y su afectación, para que quien hoy está por fuera de los registros quede identificado.

- Un registro donde las entidades públicas y privadas reportan cada entrega, con alerta de duplicados antes de entregar. Las entidades cargan por CSV, por API o con agentes vía MCP.

- Un canal sencillo para que el comerciante consulte sus apoyos, siga su solicitud, pida un apoyo y reporte irregularidades, por formulario o con un chat asistido.

- Un tablero que muestra cómo se reparten los recursos, con el nivel de detalle que permite cada rol.

**Qué no es:** no otorga ni paga subsidios, y no reemplaza las reglas de cada programa.

**Criterios del jurado:** impacto público 30 %, solución técnica 25 %, innovación 20 %, viabilidad 15 %, pitch 10 %. Entregables: video de 1 a 1,5 minutos con pitch y demo, publicación en LinkedIn o X, y la URL pública funcionando.

**Restricciones del reto:** cumplir la Ley 1581 de 2012, publicar solo información agregada o anonimizada, funcionar en celulares de gama baja con conectividad limitada y ser fácil para personas con pocas habilidades digitales.

## Arquitectura, módulos y roles

EmpatIA tiene cuatro módulos que comparten una sola base de datos, y cada persona ve solo lo que su rol le permite.

| Módulo                              | Usuario                                | Para qué sirve                                                              |
|-------------------------------------|----------------------------------------|-----------------------------------------------------------------------------|
| 1\. Consulta y Mi espacio           | Comerciante                            | Ver sus apoyos, seguir solicitudes, pedir apoyo, reportar irregularidades   |
| 1b. Chat asistido                   | Comerciante                            | Llenar la misma solicitud conversando y reportar irregularidades            |
| 2\. Vista de la entidad             | Alcaldías, fundaciones, empresas       | Registrar entregas, cargar archivos, revisar solicitudes, responder alertas |
| 3\. Vista del ente de control       | Contraloría, Procuraduría, personerías | Revisar reportes, disputas, duplicados y riesgo por entidad                 |
| 4\. Tablero                         | Público y roles internos               | Ver cómo se reparten los recursos, con detalle según permisos               |
| 4b. Módulo satelital (experimental) | Ente de control                        | Comparar recursos entregados con recuperación vista desde satélite          |

**Roles y permisos**

| Rol                            | Qué puede hacer                                                                   |
|--------------------------------|-----------------------------------------------------------------------------------|
| Ciudadano                      | Consultar con cédula y fecha de expedición (sin registrarse), registrarse como comerciante, solicitar (requiere registro), reportar, ver sus reportes |
| Público                        | Ver el tablero agregado por comuna y descargar datos abiertos                     |
| Operador de la entidad         | Registrar entregas, cargar archivos, revisar solicitudes, responder disputas      |
| Administrador de la entidad    | Lo del operador, más invitar usuarios y asignar roles                             |
| Consulta de la entidad         | Ver solo el tablero de su entidad                                                 |
| Ente de control                | Ver todo hasta barrio con identidades enmascaradas, gestionar reportes y **reidentificar un registro** con motivo obligatorio y bitácora |
| Administrador de la plataforma | Validar entidades y convenios, administrar catálogos                              |

Los permisos se aplican en la base de datos con Row Level Security de Supabase, no solo en la pantalla. Así una entidad nunca puede leer los registros de otra, aunque alguien manipule la aplicación.

**Stack:** Next.js (frontend), FastAPI (backend), **LangChain para el chat asistido** (explicabilidad y trazabilidad de cada paso y herramienta; ver «Chat asistido»), Supabase con PostGIS (base de datos, autenticación y almacenamiento privado), despliegue en Vercel.

**Geografía del MVP:** Pereira, Manizales y Cali. Los municipios aledaños afectados (RUD) se suman solo si el tiempo alcanza.

El ciclo completo que EmpatIA hace visible:

![Ciclo de un apoyo en EmpatIA](img/empatia-ciclo.png)

La entrega puede nacer de una solicitud ciudadana o de un registro directo de la entidad; en ambos casos pasa por la revisión de duplicados, y el ciudadano cierra el ciclo confirmando o disputando.

## Identidad visual: Constancia

EmpatIA debe sentirse como un acta o un recibo foliado con sello: sobria, institucional y verificable, con la calidez de un archivo en papel y sin el típico azul de Gobierno. El mensaje para el ciudadano es "esto quedó registrado y es confiable".

**Paleta mineral y de archivo**

| Uso                    | Color         | Hex      | RGB           | Regla                                                            |
|------------------------|---------------|----------|---------------|------------------------------------------------------------------|
| Fondo crema mineral    | Crema         | \#F6F4EE | 246, 244, 238 | Textura sutil de papel rayado que se apaga en pantallas pequeñas |
| Comprobante (tarjetas) | Blanco        | \#FFFFFF | 255, 255, 255 | Toda tarjeta de apoyo, solicitud o reporte                       |
| Bordes                 | Arena         | \#DCD7CC | 220, 215, 204 | Contorno de tarjetas                                             |
| Divisiones             | Arena clara   | \#EAE6DC | 234, 230, 220 | Líneas internas entre filas                                      |
| Borde de campos        | Piedra        | \#8F897D | 143, 137, 125 | Campos de formulario                                             |
| Texto                  | Tinta grafito | \#181A1F | 24, 26, 31    | Todo el texto                                                    |
| Acciones e identidad   | Azul pizarra  | \#1F3A52 | 31, 58, 82    | Botones, enlaces, logo                                           |
| Sello                  | Rojo lacre    | \#8C2D19 | 140, 45, 25   | Solo en el sello "CONSTANCIA EMITIDA · VERIFICADO"               |
| Estado recibido        | Verde         | \#28734F | 40, 115, 79   | Siempre con ícono y palabra, nunca solo color                    |

**Tipografía IBM Plex**

- Interfaz: Plex Sans, 17 px.

- Títulos institucionales: Plex Serif.

- Folios, cédulas, fechas y montos: Plex Mono con números tabulares, para que las cifras se alineen como en un recibo.

**Componentes de la identidad**

- **Comprobante:** tarjeta blanca sobre el fondo crema, con folio en Plex Mono arriba a la derecha (por ejemplo SOL-2026-000123) y fecha de emisión.

- **Sello:** aparece al confirmar una solicitud, al consultar un apoyo entregado y al cerrar un reporte. Es la única pieza en rojo lacre.

- **Estados:** nunca dependen solo del color, porque deben leerse en pantallas de baja calidad y por personas con daltonismo. Recibido = ícono de check + palabra en verde; en proceso = reloj + palabra en azul pizarra; no se entregará = círculo con línea + palabra en grafito.

- **Datos enmascarados:** la cédula siempre aparece como CC \*\*\*\*0101 en Plex Mono.

**Accesibilidad:** el texto grafito sobre crema y sobre blanco supera ampliamente el contraste mínimo de WCAG AA. Los botones miden al menos 48 px de alto, y la textura de papel se desactiva en pantallas pequeñas y con ahorro de datos.

**Pendiente de verificar:** el contraste del verde \#28734F y del rojo \#8C2D19 sobre el fondo crema, con una herramienta de contraste, antes de usarlos en texto pequeño.

## Módulo 1: vista del comerciante

Un vendedor con un celular sencillo puede, en menos de 2 minutos, ver qué apoyos tiene a su nombre, seguir su solicitud, pedir un apoyo y avisar si aparece algo que no recibió. Ese último punto convierte al ciudadano en verificador del sistema.

### Vista 1.1: Inicio

```text
┌──────────────────────────────┐
│  EmpatIA                     │
│  Apoyos por el sismo         │
│  Consulta qué ayudas tienes  │
│  y cómo va tu solicitud.     │
│                              │
│  Tipo de documento           │
│  [ Cédula de ciudadanía  ▼ ] │
│  Número de documento         │
│  [ 1088000101            ]   │
│  Fecha de expedición         │
│  [Día ▼] [Mes ▼] [Año ▼]     │
│  ¿Dónde la encuentro?        │
│                              │
│  [        CONSULTAR        ] │
│  Tus datos están protegidos. │
│ ──────────────────────────── │
│  ¿Tienes un negocio afectado?│
│  [ Registrarme             ] │
│  ¿Quieres solicitar un apoyo?│
│  [ Llenar el formulario    ] │
│  [ Que me guíen (chat)     ] │
│ ──────────────────────────── │
│  Tengo un código de solicitud│
│  Reportar algo irregular     │
└──────────────────────────────┘
```

**Cómo funciona:**

- Teclado numérico para el documento y tres listas para la fecha, porque los calendarios nativos confunden en Android de gama baja.

- "¿Dónde la encuentro?" muestra una imagen de la cédula señalando la fecha de expedición.

- Tipos de documento: CC, CE, PPT y NIT. Si es NIT, se pide además la cédula y la fecha de quien consulta.

- El chat se carga solo si se toca, para que la pantalla pese menos de 150 KB.

- "Tengo un código" y "Reportar algo irregular" funcionan sin cédula.

- "¿Quieres solicitar un apoyo?" ofrece dos caminos al mismo nivel: "Llenar el formulario" lleva directo a la solicitud en 4 pasos, sin pasar por el chat, y "Que me guíen" abre el chat. Ambos escriben sobre el mismo borrador, así que la persona puede cambiar de camino en cualquier momento. Antes del paso 1 se piden la cédula y la fecha de expedición, con los mismos campos de la consulta. **Para solicitar hay que estar registrado:** si la persona no lo está, primero hace el registro (Vista 1.5), también por formulario o por chat, y luego sigue con la solicitud.

- La **consulta no exige registro**: cualquiera puede ver si tiene apoyos a su nombre. Registrarse tampoco obliga a solicitar.

**Verificación por dentro:** el servidor calcula HMAC-SHA256(secreto, tipo_doc + número) y compara la fecha de expedición. Si no coincide o la persona no existe, el mensaje es el mismo: "No encontramos apoyos registrados con esos datos", para que nadie pueda saber si una cédula está en el sistema. Límite de 5 intentos por documento cada 15 minutos, sin captcha. La sesión dura 15 minutos. En producción se reforzaría con un código por SMS o WhatsApp, o con GOV.CO.

### Vista 1.2: Mi espacio

```text
┌──────────────────────────────┐
│ Hola · CC ****0101   [Salir] │
│ [Mis apoyos] [Mis reportes]  │
│ ──────────────────────────── │
│ ┌ ENT-2026-004512 ─────────┐ │
│ │ Transferencia            │ │
│ │ $ 1.000.000              │ │
│ │ Alcaldía de Pereira      │ │
│ │ 15 sep 2026  ✓ Recibido  │ │
│ │ [ No lo recibí ]          │ │
│ └──────────────────────────┘ │
│ ┌ SOL-2026-000123 ─────────┐ │
│ │ Capital de trabajo       │ │
│ │ ◷ En proceso             │ │
│ │ ● Recibida      12 nov   │ │
│ │ ● En revisión   14 nov   │ │
│ │ ○ Aprobada               │ │
│ │ ○ Entregada              │ │
│ └──────────────────────────┘ │
│ Ver cómo se usan los recursos│
│ en mi ciudad →     [ Chat ]  │
└──────────────────────────────┘
```

**Estados en lenguaje claro:**

| Lo que ve la persona  | Estado interno                                                         | Qué muestra                                                                                      |
|-----------------------|------------------------------------------------------------------------|--------------------------------------------------------------------------------------------------|
| ✓ Recibido            | entregada                                                              | Tipo, valor, entidad, fecha y botón "No lo recibí"                                               |
| ◷ En proceso          | recibida, faltan_pruebas, en_revision, informacion_pendiente, aprobada | Línea de tiempo, entidad que revisa, fecha estimada y qué debe hacer la persona si le piden algo |
| ⊘ No se va a entregar | rechazada, cancelada, programa cerrado                                 | Motivo concreto, botón "Pedir revisión" y otros programas abiertos                               |

"No se va a entregar" nunca es un callejón sin salida: el motivo es específico ("Ya recibiste capital de trabajo de otra entidad"), y siempre se ofrece pedir revisión o aplicar a otro programa.

**Botón "No lo recibí":** con un toque se crea un reporte (REP-2026-000045), la entrega queda "en disputa", la entidad recibe una alerta y el caso aparece en el tablero del ente de control. El chat ofrece contar más detalles.

**Pestaña Mis reportes:** muestra los reportes hechos con datos (los anónimos se consultan con su código). Solo se ve la etapa: Recibido → En revisión → Remitido a \[ente\] → Cerrado. Botón "Agregar información" abre el chat ligado a ese reporte.

**Acceso al tablero:** "Ver cómo se usan los recursos en mi ciudad" abre el tablero público filtrado por su ciudad.

### Vista 1.3: Solicitar un apoyo

La solicitud tiene 4 pasos, y se puede llenar por formulario o por chat sobre el mismo borrador (ver la sección del chat asistido).

1.  **Tu negocio:** se elige una unidad productiva del registro (Vista 1.5). No se vuelven a pedir los datos del negocio.

2.  **Qué te pasó:** qué perdió (puesto, mercancía, ventas, herramientas) y qué apoyo necesita, con una explicación corta de cada tipo. Se precarga con la afectación declarada en el registro.

3.  **Tus pruebas (*Could*, solo si el tiempo alcanza):** solo para comerciantes informales o negocios no registrados. Ninguna es obligatoria. Sin este paso, la solicitud tiene 3 pasos y un campo de relato.

4.  **Contacto y autorización:** celular para avisos, autorización de tratamiento de datos en lenguaje claro, resumen y botón Enviar.

**Paso 3, tus pruebas (*Could*):**

```text
┌──────────────────────────────┐
│  Paso 3 de 4 · Tus pruebas   │
│  Ninguna es obligatoria.     │
│  Tu puesto ANTES del sismo   │
│  [ + Agregar foto ]          │
│  Tu puesto AHORA             │
│  [ + Tomar foto ]            │
│  Otros documentos            │
│  [ + Agregar ]               │
│  ¿Por qué necesitas el apoyo?│
│  [ texto libre ...        ]  │
│  [ Siguiente ]               │
│  Prefiero enviarlas después →│
└──────────────────────────────┘
```

| Categoría             | Ejemplos                                                                                                      | Qué demuestra                       |
|-----------------------|---------------------------------------------------------------------------------------------------------------|-------------------------------------|
| Fotos antes           | Foto vieja del celular, WhatsApp o Facebook                                                                   | Que el puesto existía               |
| Fotos después         | Puesto dañado, mercancía perdida                                                                              | El daño                             |
| Existencia del puesto | Carné o permiso de espacio público, constancia de la asociación de vendedores o de la junta de acción comunal | Que es un vendedor reconocido       |
| Actividad del negocio | Facturas de proveedores, cuaderno de ventas, pagos recibidos por Nequi o Daviplata                            | Que el negocio funcionaba           |
| Formalización         | RUT, registro mercantil                                                                                       | Negocio formal                      |
| Relato                | Texto escrito                                                                                                 | El contexto para la decisión humana |

**Revisiones automáticas de las pruebas** (informan al revisor, no deciden):

- Foto repetida en otra solicitud, con hash perceptual.

- Fecha de captura anterior o posterior al sismo, si la foto tiene metadatos.

- Lugar de la foto coincide con la ciudad declarada, sin guardar coordenadas.

- Foto borrosa u oscura: se detecta en el celular y se pide repetirla en ese momento.

- Una foto sin metadatos (por ejemplo, reenviada por WhatsApp) se marca "sin datos de fecha", no "sospechosa".

**Para gama baja:** las fotos se comprimen en el celular a menos de 200 KB, el botón abre la cámara trasera, las pruebas se suben una por una con reintento, máximo 6 fotos y 3 documentos. "Prefiero enviarlas después" deja la solicitud en "Faltan pruebas".

**Al enviar, el sistema revisa:** si la persona está en el RUD, si ya tiene una solicitud abierta del mismo tipo y si ya recibió ese tipo de apoyo.

### Vista 1.4: Constancia de solicitud

```text
┌──────────────────────────────┐
│  CONSTANCIA DE SOLICITUD     │
│  Folio  SOL-2026-000123      │
│  Fecha  12 nov 2026 15:40    │
│  CC     ****0202             │
│  Apoyo  Capital de trabajo   │
│     ╭────────────────────╮   │
│     │ CONSTANCIA EMITIDA │   │
│     │    · VERIFICADO ·  │   │
│     ╰────────────────────╯   │
│  [ Copiar ] [ Compartir ]    │
│  Qué sigue:                  │
│  1. La Alcaldía revisa       │
│     (hasta 10 días hábiles)  │
│  2. Te avisamos al celular   │
│  3. Consulta con tu cédula   │
│     o con este folio         │
└──────────────────────────────┘
```

"Compartir" abre WhatsApp con el folio, para que la persona lo guarde o se lo envíe a un familiar que la ayude.

### Vista 1.5: Registro del comerciante

Es el **registro único** de comerciantes afectados de las tres ciudades. Es independiente de la solicitud: alguien puede registrarse sin pedir nada, y para solicitar un apoyo sí tiene que estar registrado. Lo puede llenar el comerciante o un gestor o funcionario en campo que lo acompaña; los campos son los mismos. Se llena por formulario o por chat sobre el mismo borrador.

**Modelo:** una **persona** (identidad) puede tener una o más **unidades productivas** (negocios). Así sirve para formales e informales.

1.  **Quién eres:** tipo y número de documento, fecha de expedición, nombre y celular. Estos datos van a la bóveda cifrada (ver «Privacidad»).

2.  **Tu negocio:**
    - **Informal:** oficio (jugos, frutas, comidas, minutos, ropa, otro) y modalidad (ambulante, estacionario o semiestacionario).
    - **Formal:** NIT o RUT, matrícula mercantil y dirección del local.

3.  **Dónde trabajas:** ciudad y **comuna** (obligatorio; es la unidad del tablero). Para el ambulante, un **punto de referencia georreferenciable** (plaza, galería, paradero) es *Could*.

4.  **Qué te pasó:** qué perdió (puesto o local, mercancía, clientela, herramientas, lo desplazaron de su zona) y una pérdida estimada en rangos.

5.  **Autorización:** tratamiento de datos en lenguaje claro y botón «Registrarme».

Resultado: una constancia de registro con folio `REG-2026-000456`, con el mismo diseño y sello de la Vista 1.4.

**Para el tablero:** cada unidad productiva suma a su comuna (comerciantes registrados, informales frente a formales, tipo de afectación). Así se ve la brecha entre registrados y apoyados.

**Requisitos técnicos de todo el módulo:** primera pantalla de menos de 150 KB, página de inicio como componente de servidor en Next.js, prueba en "Slow 3G", letra base de 17 px, botones de 48 px, ícono junto a cada estado, y borrador guardado en localStorage si se cae la señal.

## Chat asistido

El chat no tiene su propia solicitud: chat y formulario escriben sobre el mismo borrador guardado en el servidor. La persona puede empezar conversando y terminar en el formulario, o al revés, sin perder nada, y la entidad recibe siempre la misma estructura. El chat también sirve para hacer el **registro del comerciante** (Vista 1.5).

**Es núcleo del MVP** por la rúbrica (innovación y personas con pocas habilidades digitales). Se construye con **LangChain** para la explicabilidad y la trazabilidad: cada paso del agente, cada herramienta llamada, sus argumentos y su resultado quedan guardados por conversación, y la entidad puede ver en la ficha del caso «Ver conversación del chat» con lo que el agente hizo y por qué. Dónde corre el agente (FastAPI en Python o LangChain.js en Next.js) lo decide el arquitecto en `docs/arquitectura.md`.

### Paso 0: ¿Eres una persona sorda?

Es lo primero que hace el chat, entre por donde entre la persona ("Que me guíen", "Reportar algo irregular", "No lo recibí" o el botón Chat de Mi espacio). Si la persona es sorda, el chat le ofrece hablar con un intérprete de Lengua de Señas Colombiana (LSC) gratis en el Centro de Relevo, el servicio del MinTIC con Fenascol.

```text
┌──────────────────────────────┐
│ Antes de empezar:            │
│ ¿Eres una persona sorda?     │
│ Te preguntamos para ofrecerte│
│ intérprete de lengua de señas│
│ gratis.                      │
│ [  Sí, soy sorda o sordo  ]  │
│ [           No            ]  │
└──────────────────────────────┘

Si toca Sí:
┌──────────────────────────────┐
│ Puedes hablar con nosotros   │
│ en lengua de señas (LSC).    │
│ Un intérprete te ayuda gratis│
│ con la app Centro de Relevo. │
│ [ Abrir en Play Store ↗ ]    │
│ [ No quiero instalar la app: │
│   ver en MinTIC ↗ ]          │
│ Prefiero seguir escribiendo  │
└──────────────────────────────┘
```

**Cómo funciona para la persona:**

- La pregunta sale siempre primero y con dos botones grandes (48 px), sin campo de texto. Es una sola pregunta, sin rodeos, y dice para qué se pregunta.

- Si toca **Sí**, el chat explica en frases cortas que hay intérprete gratis y muestra el botón "Abrir Centro de Relevo en Play Store", que abre la app oficial en Google Play (https://play.google.com/store/apps/details?id=co.deafcom.app) en una pestaña nueva (EmpatIA es mobile first; si la persona ya tiene la app, Android la abre directo). Debajo, un segundo botón "No quiero instalar la app: ver en MinTIC" abre la página del Centro de Relevo en MinTIC (https://mintic.gov.co/portal/inicio/Sala-de-prensa/183061:Mas-de-57-000-personas-con-discapacidad-auditiva-han-logrado-comunicarse-gracias-al-Centro-de-Relevo), que explica cómo registrarse por WhatsApp sin instalar nada (URL_CENTRO_RELEVO_INFO). Así EmpatIA sigue abierta y el borrador no se pierde.

- Debajo queda el enlace "Prefiero seguir escribiendo", que continúa el chat normal. Nadie queda obligado a salir: muchas personas sordas leen y escriben bien, y deciden ellas.

- Si toca **No**, el chat sigue directo al Modo 1 o al Modo 2, sin más preguntas.

- Los textos de esta ruta son escritos, cortos y en español simple, sin audio ni video que dependa del sonido. Para muchas personas sordas el español es su segunda lengua, después de la LSC.

- La respuesta se recuerda en el celular durante la sesión, para no repetir la pregunta si la persona sale y vuelve al chat.

**Cómo funciona por dentro:**

- La pregunta y la respuesta las pinta el frontend con texto fijo, sin llamar al modelo de IA. Funciona aunque el modelo falle y no gasta tokens.

- Ser sordo es un dato de salud, que la Ley 1581 de 2012 trata como dato sensible. Por eso la respuesta solo se guarda en sessionStorage del celular: no va al borrador, ni al servidor, ni al modelo. Solo se cuenta, sin datos personales, cuántas veces se tocó "Abrir Centro de Relevo en Play Store", para saber si la ruta se usa.

- El enlace vive en una variable de configuración (URL_CENTRO_RELEVO), porque el MinTIC contrata el operador del servicio y la dirección podría cambiar. Se revisa que funcione antes de la demo.

- El Centro de Relevo usa datos móviles para la videollamada; algunos planes de Claro permiten usarlo aunque se acaben los datos. Esto se puede mencionar en la pantalla de Sí si se confirma.

### Modo 1: Pedir un apoyo

```text
┌──────────────────────────────┐
│ Te ayudo a pedir tu apoyo    │
│              [Ver formulario]│
│ ──────────────────────────── │
│ ¿Qué vendías y dónde?        │
│  > jugos en un carrito en el │
│    centro de pereira         │
│ ┌ Anoté esto ──────────────┐ │
│ │ Ciudad   Pereira         │ │
│ │ Barrio   Centro          │ │
│ │ Negocio  Ambulante       │ │
│ │ [✓ Está bien] [Corregir] │ │
│ └──────────────────────────┘ │
│ ¿Tienes una foto del carrito │
│ antes del sismo?             │
│ [ Agregar foto ] [No tengo]  │
│ Progreso ●●●○  3 de 4        │
└──────────────────────────────┘
```

**Cómo funciona para la persona:**

- Después de cada respuesta aparece la tarjeta "Anoté esto" con los campos que llenó el chat, para confirmar o corregir.

- Cuando hay opciones de catálogo, el chat muestra botones en lugar de pedir texto.

- El botón de cámara para las pruebas aparece dentro del chat.

- "Ver formulario" abre el formulario con todo lo llenado, marcado como "desde el chat". "Seguir en el chat" vuelve a la conversación, que retoma lo que falta.

- La solicitud solo se envía cuando la persona toca Enviar en la tarjeta de resumen. El modelo nunca la envía.

**Cómo funciona por dentro:**

| Herramienta del chat       | Qué hace                                                     | Qué se ve                        |
|----------------------------|--------------------------------------------------------------|----------------------------------|
| ver_borrador()             | Lee qué campos faltan                                        | Nada; el chat sabe qué preguntar |
| actualizar_campos(campos)  | Propone valores; el servidor los valida contra los catálogos | Tarjeta "Anoté esto"             |
| mostrar_opciones(campo)    | Muestra las opciones de un catálogo                          | Botones                          |
| pedir_evidencia(categoria) | Pide una prueba                                              | Botón de cámara o archivo        |
| programas_abiertos(ciudad) | Lista programas abiertos                                     | Tarjetas de programas            |
| mostrar_resumen()          | Arma la revisión final                                       | Resumen con botón Enviar         |

No existe una herramienta para enviar la solicitud. El botón Enviar llama directo a POST /solicitudes.

El borrador guarda cada campo con su valor, su origen (chat o formulario) y si la persona lo confirmó. Se guarda en el servidor y en el celular, para no perder nada si se cae la señal.

**Del lenguaje de la persona al catálogo:** "vendo jugos en un carrito" se traduce a tipo_negocio: ambulante. Si el modelo no está seguro, pregunta con botones ("¿Tu puesto se mueve o está siempre en el mismo lugar?"). El servidor rechaza cualquier valor fuera del catálogo.

**El relato** se guarda con las palabras de la persona. El modelo no lo reescribe; el resumen para la entidad se genera aparte y con la etiqueta "Resumen automático; lee el relato original".

### Modo 2: Reportar una irregularidad

Se entra desde "Reportar algo irregular" en el inicio (sin cédula), desde "No lo recibí" en Mi espacio, o cuando el chat detecta una irregularidad en la conversación.

| Tipo de irregularidad                | Cómo lo diría la persona                            |
|--------------------------------------|-----------------------------------------------------|
| Apoyo registrado que no recibió      | "Me sale que me dieron un millón y nunca me llegó"  |
| Recibió menos de lo registrado       | "Me dieron 500 y aquí dice un millón"               |
| Cobro por inscribirse o recibir      | "Un señor me pidió 50 mil para meterme en la lista" |
| Intermediario que se queda con parte | "El líder del barrio se quedó con una parte"        |
| Apoyo a personas no afectadas        | "Le dieron a gente que ni vende en la calle"        |
| Condicionamiento político            | "Si no votaba por X no me daban nada"               |
| Trato discriminatorio                | "No me dejaron inscribir por ser venezolano"        |

**Flujo:** la persona cuenta lo que pasó; el chat pregunta solo lo que falta (ciudad y barrio, fecha aproximada, entidad o programa, prueba opcional); pregunta si el reporte es anónimo o con datos; muestra la tarjeta de resumen; la persona confirma y recibe su folio REP-2026-000045.

**Qué hace la IA:** estructura el relato, sugiere a qué ente corresponde (Procuraduría, Contraloría, Fiscalía o personería) y agrupa reportes parecidos del mismo programa y barrio.

**Qué no hace:** no decide si hubo corrupción, no pide cédula en reportes anónimos, no promete resultados y no publica nombres. Si la persona menciona a alguien, ese dato queda con acceso restringido para el ente de control.

**Protección de quien reporta:** anónimo por defecto, sin guardar IP ni datos del dispositivo en reportes anónimos, fotos sin metadatos de ubicación. Si hay amenazas, el chat deja de preguntar, muestra las líneas de emergencia y de denuncia (123 y Fiscalía) y marca el reporte como prioritario.

### Reglas de privacidad del chat

- La cédula, la fecha de expedición y el celular se piden con campos dentro del chat que van directo al servidor. Nunca pasan por el modelo de IA.

- Las fotos se suben directo al almacenamiento privado; el modelo solo sabe "foto agregada".

- El modelo no tiene acceso directo a la base de datos, solo a las herramientas de la tabla.

- No decide si alguien recibe un apoyo ni promete montos o fechas que no estén en los datos del programa.

## Módulo 2: vista de la entidad

Las alcaldías, fundaciones y empresas registran aquí cada entrega, revisan las solicitudes ciudadanas y responden las alertas. Cada usuario entra con su propio correo, no con una contraseña compartida por la entidad, para que toda entrega tenga un responsable identificable.

### Vista 2.1: Inicio de sesión

```text
┌──────────────────────────────┐
│  EmpatIA   · Entidades       │
│  Correo institucional        │
│  [ ana@fundacionx.org    ]   │
│  Contraseña                  │
│  [ ••••••••              ]   │
│  ¿Olvidaste tu contraseña?   │
│  [        INGRESAR         ] │
│  ¿Tu entidad no está         │
│  registrada? Regístrala →    │
│ ──────────────────────────── │
│  Acceso de demostración:     │
│  [Alcaldía] [Fundación]      │
│  [Ente de control] [Admin]   │
└──────────────────────────────┘
```

- Supabase Auth: correo y contraseña, recuperación por correo. En producción, segundo factor para operadores y entes de control.

- El acceso de demostración en un clic es indispensable, porque el jurado prueba la URL sin acompañamiento.

### Vista 2.2: Registro de la entidad

**Consideraciones:**

1.  Verificar que la entidad existe: NIT con dígito de verificación (algoritmo de la DIAN) y certificado de existencia y representación legal.

2.  Saber quién responde: representante legal y responsable de protección de datos.

3.  Definir la base legal: convenio con una entidad pública (Ruta A) o autorización propia de cada beneficiario (Ruta B).

4.  Limitar el alcance: municipios y tipos de apoyo. Una entrega fuera del alcance se bloquea.

5.  Correo institucional: un registro con correo personal en nombre de una alcaldía se marca para revisión.

6.  Nada se activa sin validación humana del administrador de la plataforma.

**Formulario en 4 pasos:**

1.  **Datos de la entidad:** tipo (pública, privada, fundación u ONG, cooperación internacional), NIT, razón social, domicilio.

2.  **Responsables:** representante legal, responsable de protección de datos, usuario administrador.

3.  **Base legal y alcance:** Ruta A (entidad pública responsable, número y vigencia del convenio, municipios y tipos autorizados) o Ruta B (modelo de autorización que incluya compartir datos con el registro y los entes de control); municipios, tipos de apoyo y programas con fuente de recursos y presupuesto.

4.  **Documentos y compromisos:** certificado de Cámara de Comercio, convenio o política de tratamiento de datos, aceptación de términos y declaración de veracidad.

Estados de la entidad: Pendiente de validación → Validada → Suspendida, o Rechazada con motivo. Una vez validada, su administrador invita usuarios y asigna roles.

### Vista 2.3: Inicio de la entidad

```text
┌───────────────────────────────────────────────────┐
│ Fundación Ejemplo · Encargada de Alcaldía Pereira │
│ Ana Gómez (Operadora)                  [Perfil ▼] │
├───────────────────────────────────────────────────┤
│ 1.240 entregas · $ 890 M · 3 programas activos    │
│                                                   │
│ Necesitan tu atención                             │
│ · 12 solicitudes ciudadanas por revisar        →  │
│ · 3 alertas de duplicado sin resolver          →  │
│ · 2 disputas "No lo recibí"                    →  │
│ · Tu convenio vence en 14 días                 →  │
│                                                   │
│ [ Cargar archivo ]     [ Registrar una entrega ]  │
│ [ Solicitudes ]        [ Tablero ]                │
└───────────────────────────────────────────────────┘
```

Lo primero que ve la entidad son sus pendientes, no gráficos: así la plataforma es una herramienta de trabajo y no solo un lugar para reportar.

### Vista 2.4: Carga masiva (CSV o Excel)

1.  **Descargar la plantilla:** Excel con columnas en orden, listas desplegables para tipo de apoyo y municipio, y una hoja de instrucciones.

2.  **Subir el archivo:** .csv o .xlsx, hasta 5.000 filas.

3.  **Relacionar columnas:** si el archivo trae otros nombres ("CEDULA", "Nro documento"), el sistema sugiere la correspondencia y la persona confirma.

4.  **Validación fila por fila:** formato del documento, catálogos, geografía DIVIPOLA, fechas, alcance del convenio, evidencia de autorización (Ruta B) y duplicados.

5.  **Revisión:**

```text
50 filas
✓ 45 listas para registrar
✗  2 con errores        → [Descargar informe de errores]
!  3 posibles duplicados → decide fila por fila:
   Fila 17: [Excluir] [Registrar de todas formas: justificación ____]
```

6.  **Confirmar:** se registran las filas y se emite un folio de lote (LOTE-2026-0012).

Un duplicado registrado de todas formas exige justificación, y esa justificación queda visible para el ente de control.

**Detalles técnicos:** leer con pandas probando separadores ; y , y codificaciones utf-8 y latin-1; leer las cédulas como texto para no perder ceros ni caer en notación científica; calcular el HMAC en el servidor y borrar el archivo original después de procesarlo.

**Es Must y lo primero que se construye:** con esta misma carga se meten los **datos sintéticos** (Faker con nombres, comunas y barrios de Pereira, Manizales y Cali) con los que se prueban todos los flujos.

### Vista 2.4b: Integración con otras soluciones (CSV → API → MCP)

El dolor que más mencionó el equipo del hackatón es que hay muchas soluciones desarticuladas. Por eso EmpatIA ofrece tres puertas de entrada sobre el **mismo núcleo** (validar lote → vista previa → confirmar, idempotente y con folio de lote). Se construyen en este orden:

| Orden | Puerta | Para quién | Qué hace |
|---|---|---|---|
| 1 | **CSV o Excel** (Vista 2.4) | Alcaldías pequeñas y fundaciones | Plantilla, carga y revisión en pantalla |
| 2 | **API REST** con llave por entidad | Entidades con sistema propio (p. ej. el Tablero Unificado de Cali) | Los mismos pasos por HTTP. Contrato en `contracts/openapi.json` |
| 3 | **Servidor MCP** | Entidades que usan agentes de IA | Herramientas mínimas: ingesta de apoyos desde un CSV (`validar_lote`, `confirmar_lote`) y revisión de solicitudes (`listar_solicitudes`, `ver_ficha`, `decidir_solicitud`). Un agente puede mapear un Excel con columnas propias al esquema de EmpatIA |

- Las cédulas llegan **en claro por TLS** y el HMAC lo calcula EmpatIA. Las entidades nunca reciben la clave.
- El MCP es un envoltorio delgado sobre la API: mismas reglas, mismos permisos y misma bitácora.
- El diseño detallado de la API y del MCP lo hace `backend-api-builder`.
- **En la demo:** el jurado lo verifica en el repositorio. Se menciona en el pitch.

### Vista 2.5: Bandeja de solicitudes y ficha del caso

Aquí llegan las solicitudes del Módulo 1, con filtros por estado, programa y barrio, y los días que lleva cada una esperando.

```text
┌─────────────────────────────────────────────────────┐
│ SOL-2026-000123 · CC ****0202 · Pereira, Cuba       │
│ Vendedor de puesto fijo · Pide: capital de trabajo  │
├─────────────────────────────────────────────────────┤
│ ✓ Registrado en el RUD   ✓ Sin apoyos previos       │
│ ✓ Foto "antes" previa al sismo                      │
│ ✓ Ninguna foto repetida en otras solicitudes        │
├──────────────────────────┬──────────────────────────┤
│ ANTES                    │ AHORA                    │
│ [foto del puesto]        │ [foto del puesto dañado] │
├──────────────────────────┴──────────────────────────┤
│ Otros: Constancia Asociación de Vendedores (PDF)    │
│ Relato: "Se me cayó el techo del puesto y..."       │
│ Ver conversación del chat →                         │
├─────────────────────────────────────────────────────┤
│ ☐ El puesto existía antes del sismo                 │
│ ☐ El daño es visible o está bien explicado          │
│ ☐ Las pruebas corresponden a la persona y al lugar  │
│ ☐ El apoyo pedido corresponde a la necesidad        │
│ [Aprobar] [Pedir más información] [Programar visita]│
│ [Rechazar: motivo ▼]                                │
└─────────────────────────────────────────────────────┘
```

- Antes y después lado a lado para comparar de un vistazo.

- La lista de verificación hace las decisiones más consistentes entre funcionarios y deja registro de por qué se decidió.

- "Pedir más información" pasa la solicitud a "Información pendiente" y la persona lo ve en Mi espacio.

- "Programar visita" sirve para casos sin pruebas digitales.

- El rechazo exige un motivo de una lista en lenguaje claro, que es el que ve la persona.

- "Marcar como entregada" crea la entrega automáticamente y la deja ligada a la solicitud.

### Vista 2.6: Registro de una entrega individual

Pasos: programa → beneficiario → apoyo → ubicación → base legal → revisión y alerta de duplicado.

- **Encabezado automático:** "Fundación Ejemplo · Encargada de la Alcaldía de Pereira · Convenio N.° 045-2026 · Vigente hasta 31/03/2027".

- **Beneficiario:** tipo (persona natural, entidad pública u organización), tipo y número de documento (guardado como HMAC), sin nombre, teléfono ni dirección si no se necesitan. Si el documento es de un menor, se pide registrar al adulto responsable del hogar.

- **Ubicación sin dirección exacta:** departamento, municipio, zona urbana o rural, comuna o localidad, barrio o vereda.

- **Base legal:** en Ruta A, etiqueta automática y validación de vigencia y alcance del convenio; en Ruta B, medio y fecha de la autorización, código del soporte y declaración de custodia.

- **Evidencia de la entrega:** número de comprobante de pago o de acta.

| Tipo de apoyo      | Campos adicionales                                            |
|--------------------|---------------------------------------------------------------|
| Transferencia      | Medio (banco, billetera digital, giro), número de transacción |
| Capital de trabajo | Valor, uso previsto                                           |
| Arriendo           | Valor mensual, número de meses                                |
| Reparación         | Qué se reparó, valor o materiales                             |
| Crédito            | Monto, tasa, plazo, entidad financiera                        |
| Kit humanitario    | Contenido, valor estimado                                     |
| Alivio tributario  | Impuesto, periodo, valor del alivio                           |

### Vista 2.7: Alertas e irregularidades

| Tipo                                                         | Qué ve la entidad                                                    | Qué puede hacer                                                       |
|--------------------------------------------------------------|----------------------------------------------------------------------|-----------------------------------------------------------------------|
| Disputa "No lo recibí"                                       | La entrega completa y el comentario del beneficiario                 | Responder con evidencia, corregir el registro o reconocer el problema |
| Alerta de duplicado                                          | Que la persona ya recibió el mismo tipo de apoyo, sin decir de quién | Cancelar la entrega o justificarla                                    |
| Reporte ciudadano (cobros, intermediarios, condicionamiento) | Solo un aviso de que hay un reporte en revisión sobre su programa    | Nada directo; el ente de control decide si pide información           |

El texto de un reporte no se muestra a la entidad señalada, porque podría exponer a quien denunció o permitir que se borren pruebas. Cada disputa tiene un plazo de respuesta de 5 días hábiles, y el tablero muestra el porcentaje de disputas respondidas a tiempo por entidad.

### Operación mínima

| Funcionalidad               | Cómo                                                                            |
|-----------------------------|---------------------------------------------------------------------------------|
| Registro e inicio de sesión | Supabase Auth                                                                   |
| Perfil                      | Nombre, cargo, entidad, rol, cambio de contraseña                               |
| Usuarios de la entidad      | El administrador invita por correo, asigna rol y desactiva                      |
| Permisos                    | Rol en el token y Row Level Security en cada tabla                              |
| Bitácora                    | Quién, cuándo y qué cambió en cada registro                                     |
| Responsive                  | Desde el celular: las tablas se convierten en tarjetas y los gráficos se apilan |
| Sesiones                    | Expiran por inactividad                                                         |

## Módulo 3: vista del ente de control

Contraloría, Procuraduría, personerías y MinTIC ven aquí las señales de riesgo de todo el sistema: reportes ciudadanos, disputas, duplicados justificados y entidades que no responden. Ven todo hasta barrio, pero siempre con identidades enmascaradas.

### Vista 3.1: Inicio del ente de control

```text
┌───────────────────────────────────────────────────┐
│ EmpatIA   · Procuraduría Provincial de Pereira    │
├───────────────────────────────────────────────────┤
│ 38 reportes abiertos · 11 prioritarios            │
│ 24 disputas "No lo recibí" · 9 sin respuesta      │
│ 17 duplicados registrados con justificación       │
│                                                   │
│ Entidades con más señales de riesgo               │
│ Entidad              Entregas  Disputas  Reportes │
│ Fundación Z            320       4,1 %      6     │
│ Alcaldía X           2.140       0,6 %      3     │
│                                                   │
│ [ Reportes ] [ Disputas ] [ Duplicados ] [Tablero]│
└───────────────────────────────────────────────────┘
```

### Vista 3.2: Bandeja de reportes

- Lista con folio, tipo, ciudad y barrio, programa señalado, fecha, prioridad y canal (formulario, chat o "No lo recibí").

- Cada reporte muestra la clasificación sugerida por la IA y el ente sugerido, con la opción de corregirlos. La clasificación final queda guardada para medir qué tan bien clasifica la IA.

- Los reportes parecidos aparecen agrupados: por ejemplo, 4 reportes de cobro por inscripción en el mismo barrio y programa.

- Acciones: cambiar estado (Recibido → En revisión → Remitido a \[ente\] → Cerrado), pedir información a la entidad, remitir a otro ente.

- Los nombres mencionados en los relatos solo los ve el ente de control.

### Vista 3.3: Disputas y duplicados

- **Disputas:** entrega señalada, respuesta de la entidad con su evidencia y días transcurridos. Una disputa sin respuesta en 5 días hábiles se resalta.

- **Duplicados justificados:** cada caso en que una entidad registró un apoyo repetido, con la justificación escrita y quién la firmó.

### Vista 3.4: Indicador de riesgo por entidad

Riesgo = (disputas + reportes) ÷ entregas registradas, junto con el porcentaje de disputas respondidas a tiempo y la fecha del último registro. El indicador ordena dónde mirar primero; no es una sanción ni una prueba.

### Vista 3.5: Validación de entidades y convenios

El administrador de la plataforma (y, si se define así, la entidad pública responsable) revisa los registros pendientes: NIT, certificado, convenio y alcance. Aprueba, rechaza con motivo o suspende. Las entregas nuevas se bloquean cuando un convenio vence, con aviso 15 días antes.

## Módulo 4: tablero público y de control

Es un solo tablero, **público y sin iniciar sesión**, diseñado para celular primero (gama baja y conexión limitada). Cambia según quién lo ve: el público ve agregados por comuna, cada entidad ve el detalle de sus propias entregas y el ente de control ve todo el sistema hasta barrio, en el mismo tablero.

| Nivel           | Detalle geográfico                                   | Qué ve                                                                             |
|-----------------|------------------------------------------------------|------------------------------------------------------------------------------------|
| Público         | **Comuna**                                           | Agregados, con "\<10" en grupos pequeños                                           |
| Entidad         | Barrio solo de sus entregas; comuna para el resto    | Su gestión y su posición frente al total                                           |
| Ente de control | Comuna y barrio de todo el sistema                   | Todo, con identidades enmascaradas, alertas, duplicados, riesgo y módulo satelital |

```text
┌───────────────────────────────────────────────────┐
│ EmpatIA   · Cómo se usan los recursos             │
│ [Ciudad ▼] [Entidad ▼] [Tipo de apoyo ▼] [Fechas] │
├───────────────────────────────────────────────────┤
│ En Pereira se han apoyado 4.210 personas con      │
│ $ 3.800 M. Faltan 1.900 afectados por atender.    │
├────────────┬────────────┬────────────┬────────────┤
│ Personas   │ Dinero     │ % afectados│ Duplicados │
│ apoyadas   │ entregado  │ atendidos  │ evitados   │
├────────────┴────────────┴────────────┴────────────┤
│ [ Mapa por municipio / comuna ]  (se abre al tocar)│
├───────────────────────────────────────────────────┤
│ Por entidad · Por tipo de apoyo · En el tiempo    │
│ Presupuesto vs. entregado por programa            │
│ [ Descargar datos abiertos (CSV) ]                │
└───────────────────────────────────────────────────┘
```

Las cifras del mockup son ilustrativas; en la demo salen de los datos sintéticos.

**Indicadores principales:**

| Indicador                | Cómo se calcula                                          |
|--------------------------|----------------------------------------------------------|
| Personas apoyadas        | Personas únicas con al menos una entrega                 |
| % de afectados atendidos | Personas apoyadas ÷ afectados registrados (RUD)          |
| Dinero entregado         | Suma de valores registrados                              |
| Solicitudes              | Recibidas, aprobadas, rechazadas y pendientes            |
| Tiempo de respuesta      | Días promedio entre solicitud y decisión                 |
| Duplicados evitados      | Alertas en que la entidad canceló la entrega, y su valor |
| Afectados sin apoyo      | La brecha: quiénes se están quedando por fuera           |
| Comerciantes registrados | Unidades productivas en el registro único, informales frente a formales, y cuántas tienen al menos un apoyo |
| Reportes ciudadanos      | Recibidos, en revisión y cerrados                        |

**Secciones:**

1.  **Mapa (opcional):** coroplético por comuna de las tres ciudades, con selector de indicador. Se carga solo si se abre.

2.  **Por entidad:** entregas, dinero, tiempo de respuesta, porcentaje de disputas y fecha del último registro. Muestra quién reporta y quién no.

3.  **Por tipo de apoyo y en el tiempo:** barras de los 7 tipos y entregas por semana desde el sismo.

4.  **Trazabilidad del dinero:** fuente (Nación, alcaldía o privado) → programa con presupuesto → entidad → entregas → confirmación o disputa. Se muestra como presupuesto asignado vs. entregado por programa.

5.  **Datos abiertos:** descarga en CSV, en línea con la Ley 1712 de 2014.

6.  **Solo ente de control:** brechas por barrio, duplicados justificados, entidades con más disputas, reportes y la capa satelital.

**Privacidad del tablero:** todo grupo con menos de 10 personas se muestra como "\<10". Las agregaciones se calculan en vistas de PostgreSQL y el umbral se aplica en el servidor; nunca se envían datos detallados al navegador para filtrarlos allí. Las entidades sí aparecen con su nombre, porque su gestión es información pública.

**Versión liviana:** antes de los gráficos se muestra un resumen en texto, para celulares de gama baja.

**Datos:** no se usan las cifras de informalidad de datos.gov.co, del DANE ni de las cámaras de comercio (el reto las sugiere, no las exige). Si no se encuentra una fuente útil, todo sale de **datos sintéticos generados con Faker** para la región. Se mantienen las capas geográficas necesarias para el mapa (límites de comunas) y la capa satelital de Cali. Todo dato sintético se marca como tal (`is_synthetic`).

## Módulo satelital experimental

Si los recursos se usaron bien, las zonas que más recibieron deberían mostrar más recuperación en las imágenes satelitales. El módulo cruza ambas cosas por comuna para que el ente de control sepa dónde hacer preguntas; no juzga a ninguna entidad.

**Advertencias antes de construirlo:**

- **Hacen falta tres momentos:** antes, después del sismo y hoy. Con dos imágenes solo se mide daño, no reparación.

- **Nubes:** en el Eje Cafetero y en Cali la nubosidad es alta. Las imágenes de radar (Sentinel-1) atraviesan las nubes y su pérdida de coherencia entre fechas es una técnica conocida para detectar daño.

- **Resolución:** Sentinel-2 (10 m por píxel) no distingue edificios; para nivel de edificio se necesitan las imágenes de alta resolución de Planet o Vantor, con licencia no comercial.

- **Correlación no es causa:** una zona puede recuperarse por seguros o inversión privada. El índice orienta revisiones, no es evidencia por sí solo.

**Opciones, de menos a más riesgo:**

| Opción                             | Qué es                                                                                                                      | Tiempo estimado | Riesgo   |
|------------------------------------|-----------------------------------------------------------------------------------------------------------------------------|-----------------|----------|
| A. Capa existente de Cali          | La capa de 5.146 edificios dañados del Fondo Adaptación, agregada por comuna, cruzada con los recursos entregados           | 2 a 3 h         | Bajo     |
| B. Modelo preentrenado             | Modelos públicos de daño en edificios entrenados con xBD (xView2), aplicados sin reentrenar y validados con la capa de Cali | 6 a 10 h        | Alto     |
| C. Fine-tuning o regresión 0 a 100 | Ajustar un modelo con las etiquetas de Cali                                                                                 | Más de 12 h     | Muy alto |

**Recomendación:** A como base y B como experimento con hora límite (cortar si a la hora 14 no hay resultado).

**Índice de 0 a 100 sin entrenar una regresión**, calculado por comuna a partir de las clases del clasificador:

```math
\text{índice} = 100 \times \frac{0 \cdot \text{destruidos} + 0{,}33 \cdot \text{daño mayor} + 0{,}66 \cdot \text{daño menor} + 1 \cdot \text{sin daño o reparados}}{\text{total de edificios}}
```

Con la tercera imagen, la recuperación es el cambio del índice entre "después del sismo" y "hoy".

**En el tablero (solo ente de control):** capa de daño o recuperación por comuna, y un gráfico de dispersión con recursos entregados por afectado en un eje y recuperación en el otro. Las comunas con mucho dinero y poca recuperación se resaltan como "para revisar". Etiqueta visible: "Experimental. Estimación a partir de imágenes satelitales; no es evidencia por sí sola", y la licencia de las imágenes.

**Cómo se construye:** todo se calcula antes, en un notebook de Python. El resultado se carga como GeoJSON o tabla por comuna. La aplicación nunca ejecuta el modelo en vivo.

## Privacidad, base legal y seguridad

EmpatIA trata datos personales con dos bases legales y nunca publica información que identifique a una persona. Esta sección es una propuesta de diseño y debe validarla un abogado antes del pitch.

**Bases legales para registrar entregas**

|                          | Ruta A: encargada por convenio                                                  | Ruta B: autorización propia                                                        |
|--------------------------|---------------------------------------------------------------------------------|------------------------------------------------------------------------------------|
| Para quién               | Fundaciones y empresas grandes                                                  | Fundaciones pequeñas, iglesias, empresas con entregas puntuales                    |
| Base legal               | Funciones legales de la entidad pública responsable (Ley 1581, art. 10, lit. a) | Autorización previa, expresa e informada de cada beneficiario                      |
| Qué demuestra la entidad | El convenio, una vez, al registrarse                                            | Evidencia de la autorización en cada entrega                                       |
| Requisito clave          | Convenio vigente y entregas dentro de su alcance                                | Que la autorización incluya compartir datos con el registro y los entes de control |

En la Ruta A, la fundación actúa como encargada del tratamiento por cuenta de la entidad pública y solo puede usar los datos para lo que dice el convenio. La Ley 1523 de 2012 respalda esta coordinación entre actores públicos, privados y comunitarios en la gestión del riesgo.

En la Ruta B, la plataforma no guarda la copia de la autorización: guarda el medio, la fecha, el código del soporte y quién la recogió. La entidad custodia el documento, y un muestreo de auditoría (por ejemplo, 5 % de las entregas) le pide el soporte.

**Solicitudes ciudadanas:** la persona da su autorización en el paso 4, con texto en lenguaje claro que explica quién usa los datos, para qué, con quién se comparten (entidades que entregan apoyos y entes de control), qué pasa con las fotos y cómo pedir que los borren.

**El operador de la plataforma** (MinTIC o UNGRD) también necesita su base legal para consolidar los datos, con el mismo argumento de funciones legales en la gestión del riesgo. Debe quedar escrito en el documento de viabilidad.

**Modelo de datos en 3 capas**

| Capa | Contenido | Quién accede |
|---|---|---|
| 1. Bóveda de identidad | Nombre, número de documento, celular y dirección o punto de referencia, **cifrados en la API con AES-GCM** y una clave de entorno, en un esquema aparte | Solo el servicio interno de reidentificación. Cada acceso queda en `acceso_identidad` |
| 2. Capa operativa seudonimizada | Registro, entregas, solicitudes, duplicados y reportes enlazados por `person_key` (HMAC), con comuna y cédula enmascarada (`CC ****0101`) | Entidades y ente de control, según rol (RLS) |
| 3. Capa pública agregada | Vistas por comuna con k ≥ 10 aplicado **después de los filtros** | Cualquiera, sin sesión |

Términos: la capa 2 está **seudonimizada**, es decir, se puede revertir y para la Ley 1581 sigue siendo dato personal. La capa 3 está **anonimizada**.

**Reidentificación (pasar de la capa 2 a la 1)**, solo en estos casos:
1. El **ciudadano** ve sus propios datos (cédula + fecha de expedición coinciden).
2. La **entidad** ve a los beneficiarios que ella misma registró.
3. El **ente de control** toca «Ver identidad» en un caso: escribe un motivo obligatorio, se descifra **un registro** (nunca en lote), la respuesta no se guarda en caché y el acceso queda en la bitácora (quién, cuándo, qué registro y motivo).

**Medidas de protección**

- Identidad: HMAC-SHA256(secreto, tipo_doc + número) calculado en el servidor. Un hash simple no basta porque las cédulas se pueden adivinar por fuerza bruta.

- Minimización: sin datos sensibles (discapacidad, etnia). Nombre, celular y dirección solo en la bóveda cifrada, y solo cuando el registro o la solicitud los necesitan. Las entregas registradas por entidades siguen sin nombre ni dirección.

- Datos de niños, niñas y adolescentes: se registra al adulto responsable del hogar.

- Fotos y documentos: almacenamiento privado, enlaces temporales, metadatos de ubicación eliminados después de revisarlos, borrado programado (por ejemplo, 12 meses después de cerrado el caso).

- Publicación: solo agregados, con "\<10" para grupos pequeños, calculados en el servidor.

- Permisos: Row Level Security por rol y entidad.

- Consultas: mensaje genérico, límite de intentos y sesiones de 15 minutos.

- Reportes: anónimos por defecto, sin IP ni datos del dispositivo; nombres mencionados visibles solo para el ente de control.

- IA: el modelo nunca recibe cédula, fecha de expedición, celular ni fotos.

- Bitácora de cada creación, cambio y cancelación.

- "Mis datos" (habeas data): ver los datos guardados, pedir corrección y retirar la autorización.

**Normas de referencia:** Ley 1581 de 2012 y Decreto 1377 de 2013 (datos personales), Ley 1712 de 2014 (transparencia), Ley 1523 de 2012 (gestión del riesgo) y los decretos de emergencia expedidos tras el sismo.

## Modelo de datos y endpoints

Todas las vistas leen y escriben sobre estas tablas en Supabase (PostgreSQL con PostGIS), con permisos por rol y entidad.

**Tablas principales**

| Tabla                  | Campos clave                                                                                                                                                                                                       |
|------------------------|--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| entidad                | NIT, razón social, tipo, ruta de base legal, responsable de datos, estado de validación                                                                                                                            |
| convenio               | Entidad privada, entidad pública responsable, número, vigencia, municipios y tipos del alcance, archivo, estado                                                                                                    |
| usuario                | Correo, entidad, rol, activo                                                                                                                                                                                       |
| programa               | Entidad, fuente de recursos, presupuesto, tipos de apoyo, municipios, abierto o cerrado                                                                                                                            |
| persona                | `person_key` (HMAC del documento), HMAC de la fecha de expedición, últimos 4 dígitos, municipio, registrada (sí/no), marca is_synthetic |
| boveda_identidad       | person_key, nombre, número de documento, celular, dirección o punto de referencia: todo cifrado (AES-GCM). Esquema aparte, sin acceso por RLS a ningún rol |
| unidad_productiva      | Folio REG, persona, formal o informal, oficio, modalidad, NIT o matrícula (formal), ciudad, comuna (geometría), punto de referencia (*Could*), afectación y pérdida estimada, origen (chat, formulario o gestor), is_synthetic |
| acceso_identidad       | Usuario, rol, person_key, motivo, fecha (bitácora de reidentificación) |
| api_key                | Entidad, hash de la llave, alcance, activa (API REST y MCP) |
| traza_chat             | Conversación, paso, herramienta, argumentos, resultado, fecha (trazabilidad de LangChain) |
| borrador               | Campos con valor, origen (chat o formulario) y confirmación; paso actual                                                                                                                                           |
| solicitud              | Folio, persona, programa, campos del formulario, relato, canal, estado, resultado de revisiones automáticas                                                                                                        |
| evidencia (*Could*)    | Solicitud, categoría, ruta privada del archivo, hash perceptual, fecha de captura, coincidencia de lugar, fecha de borrado                                                                                         |
| revision               | Solicitud, revisor, lista de verificación, decisión, motivo                                                                                                                                                        |
| entrega                | Folio, persona, entidad, programa, tipo, valor, fecha, ubicación, base legal, convenio, comprobante, lote, solicitud de origen, estado (vigente, en disputa, cancelada)                                            |
| evidencia_autorizacion | Entrega, medio, fecha, código del soporte, quién la recogió, estado de auditoría                                                                                                                                   |
| alerta_duplicado       | Entrega, entrega previa, decisión de la entidad, justificación                                                                                                                                                     |
| reporte                | Folio, tipo, ciudad, barrio, fecha aproximada, entidad y programa señalados, descripción (restringida), canal, anónimo, contacto, clasificación sugerida y final, ente, estado, prioridad, entrega asociada, grupo |
| bitacora               | Usuario, acción, tabla, registro, antes y después, fecha                                                                                                                                                           |
| indice_satelital       | Comuna, índice antes, después y hoy, fuente y licencia                                                                                                                                                             |

**Estados de la solicitud:** recibida → faltan_pruebas → en_revision → informacion_pendiente → aprobada \| rechazada → entregada.

**Endpoints**

| Método      | Endpoint                               | Qué hace                                                                     |
|-------------|----------------------------------------|------------------------------------------------------------------------------|
| POST        | /consulta                              | Documento y fecha de expedición: historial y solicitudes, o mensaje genérico |
| GET         | /solicitudes/{folio}                   | Estado y línea de tiempo                                                     |
| POST        | /registro                              | Registro del comerciante (persona + unidad productiva); devuelve folio REG   |
| POST        | /identidad/{person_key}/revelar        | Reidentificación de un registro (ente de control, motivo obligatorio, bitácora) |
| GET         | /programas?ciudad=                     | Programas abiertos                                                           |
| POST        | /borradores                            | Crea el borrador de solicitud                                                |
| GET / PATCH | /borradores/{id}                       | Lee o actualiza campos con validación de catálogos                           |
| POST        | /borradores/{id}/evidencias            | Sube una prueba y corre revisiones automáticas                               |
| POST        | /solicitudes                           | Convierte el borrador en solicitud (solo desde el botón Enviar)              |
| POST        | /chat                                  | Conversación con herramientas limitadas                                      |
| POST        | /entregas/{id}/disputa                 | "No lo recibí"                                                               |
| POST        | /reportes                              | Reporte de irregularidad                                                     |
| GET         | /reportes/{folio}                      | Estado del reporte                                                           |
| POST        | /entidades                             | Registro de entidad                                                          |
| POST        | /entregas                              | Registro individual con alerta de duplicado                                  |
| POST        | /lotes                                 | Carga masiva: validación y vista previa                                      |
| POST        | /lotes/{id}/confirmar                  | Registra las filas aprobadas                                                 |
| GET         | /solicitudes/{folio}/ficha             | Ficha del caso para la entidad                                               |
| POST        | /solicitudes/{folio}/revision          | Decisión con lista de verificación                                           |
| POST        | /solicitudes/{folio}/pedir-informacion | Pasa a información pendiente                                                 |
| GET         | /tablero?nivel=&filtros=               | Agregados según el rol, con umbral de 10                                     |
| GET         | /datos-abiertos.csv                    | Descarga pública                                                             |

Los mismos endpoints de lotes y solicitudes se exponen a otras entidades con **llave de API**, y el **servidor MCP** los envuelve (ver Vista 2.4b).

## MVP, prioridades y guion del video

El MVP debe mostrar un apoyo seguido de principio a fin: solicitud o registro, revisión de duplicados, entrega, confirmación o disputa del ciudadano y tablero. Todo lo demás se recorta antes que eso.

**Orden de construcción**

1.  Modelo de datos en 3 capas (bóveda cifrada, HMAC, RLS), inicio de sesión, roles y cuentas de demostración por rol. Entidades precargadas **con sus datos completos** (NIT, convenio, Ruta A o B y alcance).

2.  **Carga masiva por CSV** y lote de **datos sintéticos (Faker)** de las tres ciudades.

3.  Consulta ciudadana y Mi espacio con estados.

4.  Registro del comerciante (Vista 1.5).

5.  Registro individual de entregas con alerta de duplicado.

6.  Borrador compartido, formulario de solicitud y **chat con LangChain** conectado al borrador, con traza.

7.  Tablero público por comuna con niveles de permiso.

8.  Bandeja de solicitudes con ficha del caso.

9.  "No lo recibí", reportes por chat, bandeja del ente de control y «Ver identidad» con bitácora.

10. API REST con llave por entidad y luego servidor MCP.

11. Módulo satelital, opción A; opción B solo como experimento con hora límite.

12. *Could*: pruebas fotográficas (paso 3 de la solicitud, alerta de foto repetida), punto de referencia del ambulante, registro de entidad por formulario y municipios aledaños.

**Si hay que recortar, en este orden:** todo lo *Could*, módulo satelital, MCP, mapa del tablero (quedan los indicadores). Nunca se recortan la carga por CSV, la consulta, el registro del comerciante, el registro con duplicado, la solicitud con chat, la disputa ni el tablero público.

**Personas ficticias de la demo**

| Persona  | Cédula     | Ciudad    | Situación                                                                           |
|----------|------------|-----------|-------------------------------------------------------------------------------------|
| María    | 1088000101 | Pereira   | Recibió \$1.000.000 de la Alcaldía y le aparece una segunda entrega que no reconoce |
| Jorge    | 1088000202 | Pereira   | No ha recibido nada; pide apoyo por el chat                                         |
| Luz Dary | 1053000303 | Manizales | Recibió un auxilio de arriendo de \$357.000                                         |

**Guion del video (60 a 90 segundos)**

| Tiempo    | Escena                                                                                                                                                                             | Qué demuestra                    |
|-----------|------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|----------------------------------|
| 0 a 10 s  | El problema: listados que no se cruzan, duplicados y personas sin nada                                                                                                             | Pertinencia                      |
| 10 a 25 s | Jorge escribe en el chat "vendía jugos en un carrito en el centro"; aparece "Anoté esto", abre el formulario con los campos llenos y recibe su constancia con sello                | IA con criterio y accesibilidad  |
| 25 a 40 s | La funcionaria abre el caso de Jorge: fotos antes y después, y la alerta "Esta foto también se usó en otra solicitud"                                                              | Decisión humana apoyada en datos |
| 40 a 50 s | La Fundación intenta registrar otra transferencia a María y sale la alerta de duplicado                                                                                            | Prevención antes de entregar     |
| 50 a 65 s | María ve una entrega que no reconoce, toca "No lo recibí" y cuenta que un intermediario se quedó con la mitad; el reporte llega al ente de control agrupado con otros 3 del barrio | El ciudadano como verificador    |
| 65 a 80 s | Tablero: personas apoyadas, dinero, brecha y riesgo por entidad                                                                                                                    | Trazabilidad de principio a fin  |
| 80 a 90 s | Cierre: "Cada apoyo, con constancia" y la URL                                                                                                                                      | Pitch                            |

**Pendientes**

- [x] Actualizar los criterios del jurado en el CLAUDE.md del repo (impacto 30, técnica 25, innovación 20, viabilidad 15, pitch 10).

- [ ] Decidir dónde corre el agente LangChain (FastAPI o Next.js) y dejarlo en `docs/arquitectura.md`.

- [ ] El guion del video de esta sección se revisa al final, con el MVP listo.

- [ ] Escribir 01-problema.md y 06-viabilidad.md, incluida la base legal del operador.

- [ ] Validar la sección de base legal con un abogado o con el funcional del equipo.

- [ ] Verificar el contraste del verde y del rojo lacre sobre el fondo crema.

- [ ] Agregar al README la sección "Qué preparamos antes del evento".

- [ ] Preparar la publicación de LinkedIn o X.
