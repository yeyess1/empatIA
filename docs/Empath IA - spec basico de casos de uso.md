# EmpatIA: spec básico de casos de uso

Dec 12, 2026 · @Frank · Alineado con `docs/producto/02-solucion.md` y `docs/producto/03-flujos-demo.md` el 12/12/2026

> Si este spec difiere de `docs/producto/02-solucion.md`, manda `02-solucion.md`.

## Contexto y alcance

EmpatIA tendrá 28 casos de uso: 22 obligatorios, 1 deseable y 5 opcionales, pensados para construirse con IA en 21 horas continuas. Este spec nombra y prioriza los casos de uso y sus requerimientos; los flujos principal, alterno y de excepción de cada uno se definen después. El guion paso a paso de la demo está en `docs/producto/03-flujos-demo.md`.

Reto: "Apoyos que se pueden seguir" (MinTIC, GovTech Hackathon 2026). El objetivo es que un apoyo a vendedores y comerciantes, formales e informales, afectados por el sismo del 10 de agosto de 2026 en Pereira, Manizales y Cali se pueda seguir de principio a fin, y que la ciudadanía vea qué se entregó, cuánto, cuándo y dónde, sin exponer datos personales. EmpatIA no otorga ni paga subsidios, y no reemplaza las reglas de cada programa.

Prioridades (las mismas de `03-flujos-demo.md`):

- **Obligatorio (Must):** sin esto no hay demo ni se cumple el reto.
- **Deseable (Should):** se construye después de lo obligatorio; en la demo se muestra o se menciona en el pitch.
- **Opcional (Could):** solo si sobra tiempo; es lo primero que se recorta.

Todos los casos de uso funcionan con datos sintéticos, pero con la misma lógica, permisos y registros que tendrían en producción.

Si hay que recortar, el orden es: todo lo opcional, el módulo satelital, el servidor MCP y el mapa del tablero (quedan los indicadores). Nunca se recortan la carga por CSV, la consulta, el registro del comerciante, el registro de entregas con alerta de duplicado, la solicitud con chat, la disputa ni el tablero público.

## Actores y roles

Hay cinco actores y cuatro vistas: comerciante, entidad, ente de control y tablero. El tablero es uno solo y cambia el nivel de detalle según el rol.

| Actor | Vista que usa | Cómo entra | Qué ve |
| --- | --- | --- | --- |
| Comerciante | Consulta, Mi espacio, registro y chat | Cédula + fecha de expedición, o folio de solicitud o de reporte. Para consultar no necesita registrarse; para solicitar, sí | Solo sus apoyos, solicitudes y reportes |
| Entidad pública o privada | Vista de la entidad | Correo y contraseña de cada usuario (operador, administrador o consulta) | Las entregas que registró y las solicitudes de sus programas. En el tablero, barrio de lo suyo y comuna para el resto |
| Ciudadano / público | Tablero | Sin registro | Datos agregados por comuna; grupos de menos de 10 como "<10"; datos abiertos en CSV |
| Ente de control (Contraloría, Procuraduría, personerías) | Vista del ente de control y tablero | Correo y contraseña | Todo el sistema hasta barrio, con identidades enmascaradas. Puede reidentificar un registro con motivo |
| Administrador de la plataforma | Validación de entidades | Correo y contraseña | Entidades y convenios por validar. Es opcional: en la demo las entidades vienen precargadas y validadas |

Los permisos se aplican en la base de datos (Row Level Security), no solo en la pantalla. Para el jurado hay acceso de demostración en un clic por rol: Alcaldía, Fundación, Ente de control y Admin.

### Base legal para registrar entregas

Cada entrega guarda la base legal con la que la entidad trata los datos del beneficiario. Depende de quién registra:

| Base legal | Quién la usa | Qué se valida en cada entrega |
| --- | --- | --- |
| Entidad pública | Alcaldías y demás entidades del Estado | Sus funciones legales (Ley 1581, art. 10 lit. a). Etiqueta automática |
| Ruta A: encargada por convenio | Fundaciones y empresas con convenio con una entidad pública | Convenio vigente y entrega dentro de su alcance (municipios y tipos de apoyo). Etiqueta automática; una entrega fuera del alcance o con el convenio vencido se bloquea |
| Ruta B: autorización propia | Fundaciones pequeñas, iglesias y empresas con entregas puntuales | Medio y fecha de la autorización del beneficiario, código del soporte y quién la recogió. La entidad custodia el documento y un muestreo de auditoría se lo pide |

### Base legal del acceso desagregado

La Contraloría y la Procuraduría sí pueden ver datos desagregados sin autorización del titular, siempre que los pidan en ejercicio de sus funciones legales y los protejan después. El rol de ente de control se sostiene; el público sigue viendo solo datos agregados.

| Norma | Qué dice | Qué implica para EmpatIA |
| --- | --- | --- |
| [Ley 1581 de 2012](https://cancilleria.gov.co/normograma/compilacion/docs/ley_1581_2012.htm), arts. 10 lit. a y 13 lit. b | No se necesita autorización del titular para "información requerida por una entidad pública o administrativa en ejercicio de sus funciones legales". | El acceso del ente de control es legal sin pedir consentimiento a cada comerciante. |
| Sentencia C-748 de 2011, según [concepto SIC 18-100385](https://www.ambitojuridico.com/sites/default/files/BancoMedios/Archivos/cpto-18100385-18.pdf) | Exige un vínculo claro entre el dato y una función específica de la entidad, y la entidad que recibe asume deberes de confidencialidad, finalidad y seguridad. | Cada consulta y cada reidentificación del ente de control queda registrada con usuario, fecha y motivo. |
| [Decreto Ley 403 de 2020](https://cancilleria.gov.co/normograma/compilacion/docs/decreto_0403_2020.htm), art. 3 lit. k (desarrolla el art. 267 de la Constitución) | Los órganos de control fiscal pueden conocer toda la información "sin que le sea oponible reserva alguna", respetando el régimen de datos personales. | La Contraloría puede ver hasta barrio y reidentificar un registro con motivo. |
| [Decreto Ley 262 de 2000](https://cancilleria.gov.co/sites/default/files/Normograma/docs/decreto_0262_2000.htm), art. 24 num. 2 y art. 17 par. 1 | La Procuraduría puede exigir información a servidores públicos y a particulares con funciones públicas, sin que se le oponga reserva. | La Procuraduría entra con el mismo rol que la Contraloría. |
| [Ley 1712 de 2014](https://cancilleria.gov.co/normograma/compilacion/docs/ley_1712_2014.htm), arts. 18 lit. a y 21 | La información que afecta la intimidad se exceptúa del acceso público, y se divulga la parte no protegida. | El tablero público muestra solo agregados por comuna y oculta grupos pequeños como "<10". |

Decisiones de diseño:

- El ente de control ve identidades enmascaradas (CC \*\*\*\*0101). Con «Ver identidad» puede ver la identidad completa de **un solo registro**: escribe un motivo obligatorio, se descifra ese registro y el acceso queda en la bitácora con usuario, fecha y motivo.
- La reidentificación también aplica al propio ciudadano (ve sus datos) y a la entidad (ve a los beneficiarios que ella registró).
- La demo usa solo datos sintéticos, porque el reto prohíbe cualquier dato personal real.
- `02-solucion.md` incluye a las personerías como ente de control; su base legal para este acceso está pendiente de verificar (ver preguntas abiertas).

Esto es una revisión de normas para el spec, no un concepto jurídico; conviene validarlo con un abogado antes de producción.

## Casos de uso

Los 28 casos de uso, agrupados por actor. Los obligatorios cubren el recorrido completo del video: el comerciante se registra y solicita, la entidad revisa y entrega, otra entidad intenta un duplicado, el comerciante disputa, el ente de control revisa y la ciudadanía lo ve en el tablero. La última columna indica el flujo de `03-flujos-demo.md` donde se prueba.

| ID | Caso de uso | Actor | Objetivo | Prioridad | Flujo |
| --- | --- | --- | --- | --- | --- |
| CU-C01 | Consultar mis apoyos | Comerciante | Ver con cédula y fecha de expedición, sin registrarse, los apoyos, solicitudes y reportes a su nombre. | Obligatorio | 1 |
| CU-C02 | Registrarme como comerciante | Comerciante o gestor en campo | Inscribir a la persona y su negocio, formal o informal, con su comuna y su afectación, y recibir un folio REG. | Obligatorio | 2 |
| CU-C03 | Solicitar un apoyo por formulario | Comerciante registrado | Pedir un apoyo en máximo 4 pasos, eligiendo uno de los programas abiertos a los que tiene acceso o sin elegir ninguno, y recibir una constancia con folio SOL. | Obligatorio | 2 |
| CU-C04 | Usar el chat asistido | Comerciante | Hacer el registro, la solicitud o un reporte conversando, sobre el mismo borrador del formulario. | Obligatorio | 2, 5 |
| CU-C05 | Seguir mi solicitud | Comerciante | Ver en qué estado va su solicitud y qué debe hacer si le piden algo. | Obligatorio | 1, 3 |
| CU-C06 | Confirmar o disputar una entrega | Comerciante | Confirmar que recibió un apoyo o marcar "No lo recibí" con un toque. | Obligatorio | 5 |
| CU-C07 | Reportar una irregularidad | Comerciante o cualquier persona | Reportar cobros, intermediarios o condicionamientos, anónimo por defecto, y seguir el reporte con su folio. | Obligatorio | 5 |
| CU-C08 | Agregar pruebas fotográficas | Comerciante | Subir fotos del puesto antes y después del sismo y otros documentos a la solicitud. | Opcional | 2, 3 |
| CU-E01 | Registrar una entrega puntual | Entidad | Registrar qué, cuánto, cuándo, dónde, a quién y con qué base legal. | Obligatorio | 4 |
| CU-E02 | Cargar entregas masivas | Entidad | Subir un CSV o Excel, ver errores y posibles duplicados por fila y confirmar el lote. | Obligatorio | 8 |
| CU-E03 | Resolver alertas de duplicado | Entidad | Saber si el beneficiario ya recibió el mismo tipo de apoyo de cualquier entidad, y cancelar o justificar. | Obligatorio | 4, 8 |
| CU-E04 | Revisar solicitudes | Entidad | Decidir con la ficha del caso y una lista de verificación las solicitudes de sus programas y las que no tienen programa y sus programas abiertos pueden cubrir. | Obligatorio | 3 |
| CU-E05 | Ver mis pendientes y seguir mis apoyos | Entidad | Ver primero lo que necesita atención, y cada entrega desde que se registra hasta que se confirma o se disputa. | Obligatorio | 3 |
| CU-E06 | Responder una disputa | Entidad | Responder un "No lo recibí" con evidencia, corregir el registro o reconocer el problema. | Obligatorio | 5 |
| CU-E07 | Integrarse por API o MCP | Sistema de la entidad | Enviar lotes y revisar solicitudes desde su propio sistema o con un agente de IA. | Deseable | — |
| CU-E08 | Publicar una oferta de apoyo | Entidad | Abrir un programa con tipo de apoyo, cupos, municipios y fechas. | Opcional | — |
| CU-E09 | Priorizar beneficiarios con modelo predictivo | Entidad | Recibir una lista sugerida de quién debería recibir una oferta. | Opcional | — |
| CU-E10 | Registrar y validar una entidad | Entidad y administrador de la plataforma | Inscribir una entidad con su base legal y su alcance, y que el administrador la valide. | Opcional | 10 |
| CU-P01 | Ver los indicadores del tablero | Ciudadano / público | Ver en texto y cifras cuántas personas se apoyaron, con cuánto dinero y cuántas faltan. | Obligatorio | 7 |
| CU-P02 | Filtrar el tablero | Ciudadano / público | Filtrar por ciudad, entidad, tipo de apoyo y fechas. | Obligatorio | 7 |
| CU-P03 | Ver el mapa coroplético por comuna | Ciudadano / público | Ver en un mapa de las tres ciudades el indicador elegido, por comuna. | Obligatorio | 7 |
| CU-P04 | Descargar datos abiertos | Ciudadano / público | Descargar en CSV los datos agregados, sin datos personales. | Obligatorio | 7 |
| CU-R01 | Ver señales de riesgo y el tablero desagregado | Ente de control | Ver reportes, disputas, duplicados justificados y el riesgo por entidad, hasta barrio. | Obligatorio | 6 |
| CU-R02 | Gestionar reportes ciudadanos | Ente de control | Revisar los reportes agrupados con la clasificación sugerida por la IA, cambiarles el estado y remitirlos. | Obligatorio | 6 |
| CU-R03 | Revisar disputas y duplicados justificados | Ente de control | Ver qué disputas siguen sin respuesta y quién justificó cada duplicado. | Obligatorio | 6 |
| CU-R04 | Reidentificar un registro | Ente de control | Ver la identidad completa de un solo registro, con motivo obligatorio y bitácora. | Obligatorio | 6 |
| CU-R05 | Comparar entregas con recuperación satelital | Ente de control | Cruzar por comuna los recursos entregados con un índice de recuperación (experimental). | Opcional | 9 |
| CU-T01 | Iniciar sesión según el rol | Entidad, ente de control, administrador | Entrar con correo y contraseña, o con el acceso de demostración en un clic, y ver solo lo que su rol permite. | Obligatorio | 3, 4, 6, 8 |

CU-E08 y CU-E09 no están en `02-solucion.md`. En la demo los programas vienen precargados. La solicitud puede ligarse a uno de ellos o quedar sin programa hasta que una entidad la apruebe.

## Requerimientos funcionales

Cada requerimiento funcional apunta al caso de uso que lo origina, para que el equipo construya por caso de uso.

| ID | Requerimiento | Caso de uso |
| --- | --- | --- |
| RF-01 | Validar la identidad del comerciante con tipo de documento, número y fecha de expedición, con el mismo mensaje si los datos no coinciden o la persona no existe. | CU-C01 |
| RF-02 | Limitar a 5 intentos de consulta por documento cada 15 minutos y cerrar la sesión a los 15 minutos. | CU-C01 |
| RF-03 | Mostrar al comerciante sus apoyos (tipo, monto, entidad, fecha y estado), sus solicitudes y sus reportes. | CU-C01 |
| RF-04 | Registrar al comerciante: persona (tipo y número de documento, fecha de expedición, nombre y celular) y unidad productiva (formal: NIT o RUT, matrícula y dirección del local; informal: oficio y modalidad), ciudad y comuna obligatoria, afectación y pérdida estimada en rangos, y autorización de datos. Entregar un folio REG. | CU-C02 |
| RF-05 | Permitir consultar sin registrarse y exigir el registro para solicitar un apoyo. | CU-C01, CU-C03 |
| RF-06 | Recibir una solicitud en máximo 4 pasos (negocio, qué pasó y qué apoyo necesita, pruebas, contacto y autorización), ligada a una unidad productiva. El programa y la entidad son opcionales: la persona elige uno de los programas abiertos a los que tiene acceso (municipio, comuna, tipo de apoyo y cupos) o no elige ninguno. Si elige programa, la entidad es la dueña de ese programa. Entregar una constancia con folio SOL. | CU-C03 |
| RF-07 | Al enviar la solicitud, revisar si la persona ya tiene una solicitud abierta del mismo tipo o ya recibió ese tipo de apoyo. Las revisiones informan al revisor, no deciden. | CU-C03 |
| RF-08 | Permitir que el chat y el formulario escriban sobre el mismo borrador guardado en el servidor, para el registro, la solicitud y el reporte. | CU-C04 |
| RF-09 | Guardar la traza del agente del chat (paso, herramienta, argumentos y resultado) y mostrarla a la entidad en la ficha del caso. | CU-C04, CU-E04 |
| RF-10 | Preguntar al inicio del chat si la persona es sorda y ofrecerle el Centro de Relevo (Deseable). | CU-C04 |
| RF-11 | Mostrar el estado de una solicitud con cédula o con folio. Los 7 estados internos (recibida, faltan pruebas, en revisión, información pendiente, aprobada, rechazada y entregada) se muestran a la persona como "Recibido", "En proceso" o "No se va a entregar", con el motivo y la opción de pedir revisión. | CU-C05 |
| RF-12 | Permitir confirmar una entrega, o marcar "No lo recibí" con un toque: se crea un reporte con folio REP, la entrega pasa a "en disputa" y la entidad recibe una alerta. | CU-C06 |
| RF-13 | Recibir reportes de irregularidad (no recibido, cobro, intermediario, condicionamiento u otro) sin pedir cédula, anónimos por defecto, con folio REP, y mostrar su etapa en "Mis reportes": recibido, en revisión, remitido o cerrado. | CU-C07 |
| RF-14 | Registrar una entrega puntual con programa, beneficiario (tipo y documento, sin nombre), tipo de apoyo con sus campos propios, monto, fecha, ubicación sin dirección exacta (municipio, zona urbana o rural, comuna y barrio o vereda), base legal y número de comprobante. | CU-E01 |
| RF-15 | Guardar en cada entrega su base legal: entidad pública o Ruta A con etiqueta automática y validación de vigencia y alcance del convenio, o Ruta B con medio, fecha, código del soporte y quién recogió la autorización. Bloquear las entregas fuera del alcance o con el convenio vencido. | CU-E01, CU-E02 |
| RF-16 | Cargar entregas desde CSV o Excel (.csv o .xlsx, hasta 5.000 filas) con una plantilla, sugerir la relación de columnas, validar cada fila y mostrar los errores antes de confirmar. Cada lote queda con folio LOTE, entidad, programa, usuario, canal (CSV, API o MCP) y formato del archivo. El archivo original se borra después de procesarlo. | CU-E02 |
| RF-17 | Alertar, en registro puntual y masivo, cuando un beneficiario ya tiene el mismo tipo de apoyo de cualquier entidad, sin decir de cuál. La entidad cancela o registra con una justificación que ve el ente de control. | CU-E03 |
| RF-18 | Listar las solicitudes de los programas de la entidad, y las solicitudes sin programa que sus programas abiertos pueden cubrir (municipio, tipo de apoyo y cupos), con filtros por estado, programa y barrio, y los días que lleva cada una esperando. | CU-E04 |
| RF-19 | Decidir una solicitud con lista de verificación: aprobar, rechazar con un motivo de una lista, pedir más información o programar visita. Al aprobar una solicitud sin programa, la entidad le asigna uno de sus programas. "Marcar como entregada" crea la entrega ligada a la solicitud. | CU-E04 |
| RF-20 | Mostrar al entrar a la entidad sus pendientes (solicitudes por revisar, alertas de duplicado, disputas y convenio por vencer) y la línea de tiempo de cada entrega: registrada, confirmada, en disputa o cancelada. | CU-E05 |
| RF-21 | Permitir a la entidad responder una disputa con evidencia, corregir el registro o reconocer el problema, con un plazo de 5 días hábiles. La entidad no ve el texto del reporte ciudadano. | CU-E06 |
| RF-22 | Exponer la carga de lotes y la revisión de solicitudes por API REST con llave por entidad y por un servidor MCP, con las mismas reglas, permisos y bitácora. | CU-E07 |
| RF-23 | Publicar una oferta de apoyo con tipo, cupos, municipios y fechas. | CU-E08 |
| RF-24 | Sugerir una lista priorizada de posibles beneficiarios para una oferta publicada. | CU-E09 |
| RF-25 | Registrar una entidad (NIT con dígito de verificación, responsables, base legal y alcance) y permitir que el administrador la valide, la rechace con motivo o la suspenda. | CU-E10 |
| RF-26 | Mostrar en el tablero público, sin iniciar sesión, un resumen en texto y los indicadores: personas apoyadas, dinero entregado, porcentaje de afectados atendidos, duplicados evitados y comerciantes registrados (informales frente a formales). | CU-P01 |
| RF-27 | Filtrar el tablero por ciudad, entidad, tipo de apoyo y rango de fechas. | CU-P02 |
| RF-28 | Mostrar un mapa coroplético por comuna de las tres ciudades, con selector de indicador, que se carga solo cuando se abre. | CU-P03 |
| RF-29 | Reemplazar por "<10" cualquier grupo de menos de 10 personas, después de aplicar los filtros y calculado en el servidor. | CU-P01, CU-P02, CU-P03, CU-P04 |
| RF-30 | Descargar en CSV los datos agregados del tablero, sin datos personales. | CU-P04 |
| RF-31 | Mostrar al ente de control sus pendientes y el tablero hasta barrio con identidades enmascaradas, con el indicador de riesgo por entidad: (disputas + reportes) ÷ entregas, porcentaje de disputas respondidas a tiempo y fecha del último registro. | CU-R01 |
| RF-32 | Listar los reportes agrupados por parecido (mismo programa y barrio), con la clasificación y el ente sugeridos por la IA, que el ente de control puede corregir, cambiar de estado y remitir. | CU-R02 |
| RF-33 | Listar las disputas, resaltando las que llevan más de 5 días hábiles sin respuesta, y los duplicados justificados con su texto y quién lo firmó. | CU-R03 |
| RF-34 | Reidentificar un solo registro a la vez, con motivo obligatorio, sin guardar la respuesta en caché y dejando el acceso en la bitácora. | CU-R04 |
| RF-35 | Registrar en un log de auditoría cada vez que un usuario de una entidad o de un ente de control visualiza un registro de beneficiario, entrega o solicitud: usuario, rol, entidad, registro visto, fecha y hora, y filtros usados. | CU-E04, CU-E05, CU-R01, CU-R04 |
| RF-36 | Autenticar a entidades, entes de control y administradores, ofrecer el acceso de demostración en un clic y aplicar los permisos de cada rol en la base de datos. | CU-T01 |
| RF-37 | Cruzar por comuna los recursos entregados con un índice satelital de recuperación, marcado como experimental. | CU-R05 |
| RF-38 | Recibir hasta 6 fotos y 3 documentos por solicitud, comprimidos en el celular, con revisiones automáticas (foto repetida, fecha de captura) que informan al revisor. | CU-C08 |

## Requerimientos no funcionales

Los requerimientos no funcionales salen de las restricciones del reto y cada uno tiene una meta que se puede probar en la demo.

| ID | Categoría | Requerimiento | Cómo se verifica |
| --- | --- | --- | --- |
| RNF-01 | Datos personales | Cumplir la Ley 1581 de 2012: la demo no usa ningún dato personal real; todos los beneficiarios son sintéticos. | Revisión del dataset de la demo |
| RNF-02 | Datos personales | Separar los datos en 3 capas: bóveda de identidad cifrada (AES-GCM) en un esquema aparte, capa operativa con el documento como HMAC-SHA256 calculado en el servidor, y capa pública solo agregada. El documento nunca se guarda en texto plano y siempre se muestra enmascarado (CC \*\*\*\*0101). | Revisión de la base de datos |
| RNF-03 | Datos personales | El tablero público muestra solo datos agregados por comuna y oculta los grupos menores a 10, también después de filtrar. | Filtrar hasta un grupo de menos de 10 personas y ver "<10" |
| RNF-04 | Seguridad | Aplicar los permisos por rol y entidad en la base de datos (Row Level Security), no solo en la pantalla. | Una entidad no puede leer registros de otra por API |
| RNF-05 | Gama baja | Funcionar en Android de gama baja (2 GB de RAM) y en pantallas desde 360 px de ancho. | Prueba en un celular real o emulado |
| RNF-06 | Gama baja | La pantalla de inicio del comerciante pesa menos de 150 KB; el chat y el mapa se cargan solo cuando se abren, y el mapa usa polígonos simplificados. | Medición en el navegador |
| RNF-07 | Conectividad | La consulta del comerciante carga en menos de 5 segundos en una red 3G lenta. | Simulación de red en el navegador |
| RNF-08 | Conectividad | Un formulario a medio llenar no se pierde si se cae la conexión; se guarda en el celular y se envía al volver. | Prueba en modo avión |
| RNF-09 | Facilidad de uso | El comerciante consulta sus apoyos en menos de 2 minutos sin ayuda. | Prueba con 2 o 3 personas |
| RNF-10 | Facilidad de uso | Lenguaje sencillo, sin términos técnicos; un paso por pantalla; teclado numérico para el documento; fecha con tres listas, no calendario. | Revisión de textos y pantallas |
| RNF-11 | Accesibilidad | Contraste WCAG AA, botones de al menos 48 px de alto, letra de 17 px y estados que nunca dependen solo del color. | Revisión con herramienta de contraste |
| RNF-12 | Despliegue | La aplicación está publicada en una URL pública funcionando al cierre de la hackathon. | Abrir la URL desde un celular |
| RNF-13 | Auditoría | El log de visualizaciones (RF-35) y la bitácora de reidentificación (RF-34) son de solo inserción: nadie, ni siquiera un administrador, puede editarlos o borrarlos desde la aplicación, y lo que se muestra en la demo funciona igual en producción. | Ver un registro como entidad y comprobar que aparece en el log; intentar borrarlo y que falle |
| RNF-14 | IA | El modelo del chat nunca recibe cédula, fecha de expedición, celular ni fotos. | Revisión de la traza del agente |
| RNF-15 | Protección de quien reporta | Los reportes son anónimos por defecto y no guardan IP ni datos del dispositivo. | Revisión de un reporte anónimo en la base de datos |

## Fuera de alcance

- Pagar u otorgar subsidios: EmpatIA registra y hace seguimiento, no paga.
- Canal de WhatsApp: solo web liviana; se menciona en el pitch.
- Municipios aledaños afectados: solo si el tiempo alcanza.
- Cifras de informalidad de datos.gov.co, del DANE o de las cámaras de comercio: los datos salen de Faker para la región; se mantienen las capas geográficas y la capa satelital de Cali.
- «Quién consultó mis datos» en la consulta ciudadana.

## Preguntas abiertas

- [x] ¿Se mantiene algún canal para reportar irregularidades? Sí: formulario, chat y botón "No lo recibí" (CU-C07).
- [x] ¿La entidad responde las disputas "No lo recibí" dentro de la app? Sí, con un plazo de 5 días hábiles (CU-E06).
- [ ] ¿Qué base legal tienen las personerías para el acceso desagregado? `02-solucion.md` las incluye como ente de control.
- [x] Al solicitar, ¿el comerciante elige el programa, o el sistema lo asigna según el tipo de apoyo y la ciudad? Puede elegir uno de los programas a los que tiene acceso o ninguno: el programa y la entidad son opcionales y se fijan cuando una entidad aprueba la solicitud (RF-06, RF-18 y RF-19; decisión 13 de `07-decisiones.md`).
- [ ] ¿Se agrega el barrio al registro del comerciante? La bandeja de solicitudes filtra por barrio (RF-18), pero el registro solo pide comuna.
- [ ] RNF-04: hoy la base tiene Row Level Security activado sin políticas, y el backend se conecta con un usuario que lo ignora. ¿Se crean las políticas o se documenta que los permisos se aplican en la API? Lo decide el arquitecto.
- [ ] ¿Se mantienen CU-E08 y CU-E09, que no están en `02-solucion.md`?
