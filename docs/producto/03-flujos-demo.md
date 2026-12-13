# 03 · Flujos de demo (EmpatIA)

> Guion que se mostrará al jurado. El `e2e-tester` ejecuta estos flujos tal cual.
> Un flujo = una historia completa de usuario, con datos concretos. Fuente: vistas de `02-solucion.md` (EmpatIA).
> **Todos los datos de personas son sintéticos y ficticios** (ver `04-datos.md` §Datos sintéticos).
> Prioridad según el orden de construcción de `02-solucion.md`. **Nunca se recortan** la carga por CSV, la consulta, el registro del comerciante, el registro con duplicado, la solicitud con chat, la disputa ni el tablero público (Flujos 1 a 5, 7 y 8).
> Ajustado el 12/12/2026 con `07-decisiones.md`: registro del comerciante, tablero por comuna, «Ver identidad» y pruebas fotográficas como *Could*.

## Usuarios de demo (acceso en 1 clic)
| Dónde | Botón | Usuario | Rol |
|---|---|---|---|
| Inicio del comerciante (Vista 1.1) | Formulario de consulta con cédula | — (sin cuenta) | Comerciante |
| Inicio de sesión de entidades (Vista 2.1) | [Alcaldía] | `funcionario.pereira@demo.gov.co` (Alcaldía de Pereira) | Entidad pública |
| Inicio de sesión de entidades (Vista 2.1) | [Fundación] | `ana@fundacionejemplo.org` (Ana Gómez, Fundación Ejemplo, encargada de la Alcaldía de Pereira, convenio N.° 045-2026) | Entidad privada, Ruta A |
| Inicio de sesión de entidades (Vista 2.1) | [Ente de control] | `control@demo.gov.co` (Procuraduría Provincial de Pereira) | Ente de control |
| Inicio de sesión de entidades (Vista 2.1) | [Admin] | `admin@demo.gov.co` | Administrador de la plataforma |
| Inicio del comerciante | «Ver cómo se usan los recursos» | — (sin cuenta) | Público |

**Personas ficticias precargadas:**

| Alias | Cédula (ficticia) | Fecha de expedición | Ciudad | Situación precargada |
|---|---|---|---|---|
| **María** | `1088000101` | 14/03/2005 | Pereira, Centro | Recibió $1.000.000 de la Alcaldía de Pereira (ENT-2026-004512). Le aparece **una segunda entrega que no reconoce** (ENT-2026-004987, $1.000.000, Fundación Z) |
| **Jorge** | `1088000202` | 02/07/2010 | Pereira, Cuba | No ha recibido nada. Vende jugos en un carrito |
| **Luz Dary** | `1053000303` | 20/11/1998 | Manizales | Recibió un auxilio de arriendo de $357.000 (Alcaldía de Manizales) |

**Condiciones de todos los flujos del comerciante (1, 2 y 5):** celular de 360 px, red «Slow 3G», primera pantalla < 150 KB, letra de 17 px, botones de 48 px y estados con ícono + palabra.

---

## Flujo 1: María consulta sus apoyos (Vistas 1.1 y 1.2) · Must
- **Usuario demo**: comerciante sin cuenta, en celular
- **Objetivo**: ver qué apoyos tiene a su nombre, sin revelar si una cédula existe.

| # | Acción del usuario | Resultado esperado |
|---|---|---|
| 1 | Abre la URL | Inicio con «Consulta qué ayudas tienes y cómo va tu solicitud»: tipo de documento, número (teclado numérico) y fecha de expedición en 3 listas (día, mes, año). Enlace «¿Dónde la encuentro?» |
| 2 | Ingresa `1088000101` y una fecha equivocada → «Consultar» | «No encontramos apoyos registrados con esos datos» (el mismo mensaje que si la cédula no existe) |
| 3 | Corrige la fecha a 14/03/2005 → «Consultar» | **Mi espacio**: «Hola · CC ****0101». Pestaña «Mis apoyos» con 2 tarjetas «✓ Recibido»: ENT-2026-004512 ($1.000.000, Alcaldía de Pereira) y ENT-2026-004987 ($1.000.000, Fundación Z), cada una con el botón «No lo recibí» |
| 4 | Toca «Ver cómo se usan los recursos en mi ciudad» | Abre el tablero público filtrado por Pereira (ver Flujo 7) |

## Flujo 2: Jorge se registra y pide un apoyo por chat (Vistas 1.1, 1.5, 1.3, 1.4 y chat) · Must
- **Usuario demo**: comerciante sin cuenta, en celular
- **Objetivo**: un comerciante informal que estaba por fuera de los registros queda identificado en el registro único y pide un apoyo conversando.

| # | Acción del usuario | Resultado esperado |
|---|---|---|
| 1 | En el inicio toca «Que me guíen (chat)» e ingresa `1088000202` + 02/07/2010 en los campos del chat | El chat carga solo al tocarlo. La cédula y la fecha van al servidor por campos propios, no por el modelo |
| 2 | Paso 0: «¿Eres una persona sorda?» → toca «No» | Texto fijo, 2 botones grandes, sin llamar al modelo. Sigue al Modo 1 |
| 3 | Escribe «vendía jugos en un carrito en el centro de pereira» | Como Jorge no está registrado, el chat arranca el **registro** (Vista 1.5). Tarjeta **«Anoté esto»**: Ciudad Pereira · Comuna Centro · Informal · Oficio jugos · Modalidad ambulante, con «✓ Está bien» / «Corregir» |
| 3b | Confirma, responde qué perdió (botones) y autoriza el tratamiento de datos | **Constancia de registro** `REG-2026-000456` con sello. El chat sigue: «¿Quieres pedir un apoyo ahora?» → «Sí» |
| 4 | Toca «Está bien» y responde lo que perdió con los botones del catálogo | El chat muestra botones en lugar de pedir texto. Progreso «3 de 4» |
| 5 | (*Could*, solo si existen las pruebas) Agrega una foto del carrito antes del sismo y una de ahora | La foto se comprime en el celular (< 200 KB). El modelo solo sabe «foto agregada». Sin este paso, escribe un relato corto |
| 6 | Toca «Ver formulario» | El formulario de 4 pasos abre con todo lo llenado, marcado «desde el chat» |
| 7 | En el paso 4 escribe su celular, marca la **autorización de tratamiento de datos** (lenguaje claro) y toca «Enviar» en el resumen | El envío lo hace el botón, nunca el modelo. **Constancia de solicitud**: folio `SOL-2026-000123`, CC ****0202, «Capital de trabajo», **sello rojo «CONSTANCIA EMITIDA · VERIFICADO»** y «Qué sigue» |
| 8 | Toca «Compartir» | Abre WhatsApp con el folio |

**Variante (Should):** en el paso 2 toca «Sí, soy sorda o sordo» → ve «Abrir Centro de Relevo en Play Store ↗» (abre `URL_CENTRO_RELEVO`, la app oficial en Google Play, en otra pestaña), «No quiero instalar la app: ver en MinTIC ↗» (abre `URL_CENTRO_RELEVO_INFO`) y «Prefiero seguir escribiendo». La respuesta queda solo en `sessionStorage`.

## Flujo 3: La Alcaldía revisa la solicitud y entrega (Vistas 2.3, 2.5 y 2.7) · Must
- **Usuario demo**: `funcionario.pereira@demo.gov.co`
- **Objetivo**: decisión humana apoyada en datos, y cierre del ciclo de Jorge.

| # | Acción del usuario | Resultado esperado |
|---|---|---|
| 1 | Clic en [Alcaldía] | **Inicio de la entidad**: cifras arriba y «Necesitan tu atención» (solicitudes por revisar, alertas de duplicado, disputas «No lo recibí») |
| 2 | Abre «Solicitudes» | Bandeja con filtros por estado, programa y barrio, y días de espera |
| 3 | (*Could*) Abre `SOL-2026-000118` (precargada) | Ficha con fotos ANTES / AHORA y la alerta **«Esta foto también se usó en otra solicitud»** (SOL-2026-000097). Toca «Pedir más información» → estado «Información pendiente» |
| 4 | Abre `SOL-2026-000123` (Jorge) | ✓ Registrado en EmpatIA (`REG-2026-000456`, informal, ambulante, comuna Centro) · ✓ Sin apoyos previos. Relato y «Ver conversación del chat» con la **traza del agente** (pasos y herramientas). Si existen las pruebas (*Could*): ✓ Foto «antes» previa al sismo · ✓ Ninguna foto repetida |
| 5 | Marca la lista de verificación y toca «Aprobar» → «Marcar como entregada» ($1.000.000) | Se crea la entrega automáticamente, ligada a la solicitud |
| 6 | Jorge repite la consulta del Flujo 1 con su cédula | Ve «✓ Recibido» con la entrega nueva |

## Flujo 4: La Fundación intenta registrar un duplicado (Vista 2.6) · Must
- **Usuario demo**: `ana@fundacionejemplo.org`
- **Objetivo**: prevenir el duplicado antes de entregar, con base legal registrada.

| # | Acción del usuario | Resultado esperado |
|---|---|---|
| 1 | Clic en [Fundación] → «Registrar una entrega» | Encabezado automático: «Fundación Ejemplo · Encargada de la Alcaldía de Pereira · Convenio N.° 045-2026 · Vigente hasta 31/03/2027» |
| 2 | Programa → beneficiario persona natural, CC `1088000101` (sin nombre ni teléfono) → «Transferencia» $800.000, medio billetera digital y número de transacción → Risaralda, Pereira, urbana, Centro | Validación en línea. Ubicación sin dirección exacta |
| 3 | Base legal | **Ruta A**: etiqueta automática; el sistema valida vigencia y alcance del convenio (municipio y tipo autorizados) |
| 4 | «Revisar y guardar» | **Alerta de duplicado**: la persona ya recibió el mismo tipo de apoyo, **sin decir de qué entidad**. Opciones: «Cancelar» / «Registrar de todas formas (justificación)» |
| 5 | «Cancelar» | No se crea el registro. «Duplicados evitados» sube en 1 |
| 6 | Cambia el tipo a «Capital de trabajo» y guarda | Se registra sin alerta y aparece como CC ****0101 en Plex Mono |

## Flujo 5: María disputa una entrega con «No lo recibí» (Vista 1.2, chat Modo 2 y Vista 2.7) · Must
- **Usuarios demo**: María (comerciante) y luego la Fundación Z (entidad)
- **Objetivo**: el ciudadano como verificador del sistema.

| # | Acción del usuario | Resultado esperado |
|---|---|---|
| 1 | Desde Mi espacio (Flujo 1, paso 3) toca «No lo recibí» en ENT-2026-004987 | Con un toque se crea el reporte `REP-2026-000045` y la entrega queda **«en disputa»**. La entidad recibe una alerta |
| 2 | El chat ofrece contar más (Paso 0 → «No»). Escribe «un intermediario se quedó con la mitad» | El chat pregunta solo lo que falta (barrio, fecha aproximada) y si el reporte es anónimo o con datos |
| 3 | Confirma la tarjeta de resumen | Folio `REP-2026-000045`. En «Mis reportes» ve la etapa «Recibido» |
| 4 | La entidad señalada entra a «Alertas» | Ve la disputa con la entrega y el comentario de la beneficiaria, con plazo de 5 días hábiles. **No ve el texto del reporte ciudadano** |

## Flujo 6: El ente de control revisa señales de riesgo (Vistas 3.1 a 3.4) · Must
- **Usuario demo**: `control@demo.gov.co`

| # | Acción del usuario | Resultado esperado |
|---|---|---|
| 1 | Clic en [Ente de control] | Inicio: reportes abiertos y prioritarios, disputas y cuántas sin respuesta, duplicados con justificación, y la tabla «Entidades con más señales de riesgo» |
| 2 | Abre «Reportes» | El reporte de María aparece **agrupado con otros 3** del mismo barrio y programa, con la clasificación y el ente sugeridos por la IA, que se pueden corregir |
| 3 | Cambia el estado a «Remitido a Procuraduría» | María lo ve en «Mis reportes» |
| 4 | Abre «Disputas» y «Duplicados» | Disputas sin respuesta en 5 días resaltadas. Duplicados justificados con el texto y quién firmó |
| 5 | Revisa el indicador de riesgo por entidad | (disputas + reportes) ÷ entregas, % de disputas respondidas a tiempo y fecha del último registro |
| 6 | En el duplicado justificado de CC ****0101 toca «Ver identidad» | Pide un **motivo obligatorio**. Al confirmarlo, muestra los datos de **ese solo registro** (desde la bóveda cifrada) y el acceso queda en la bitácora con usuario, fecha y motivo |

## Flujo 7: Cualquier persona ve el tablero público (Módulo 4) · Must
- **Usuario demo**: público, sin cuenta

| # | Acción del usuario | Resultado esperado |
|---|---|---|
| 1 | Abre «Cómo se usan los recursos» | **Resumen en texto primero** («En Pereira se han apoyado … personas con $ …»). Indicadores: personas apoyadas, dinero entregado, % de afectados atendidos (RUD) y duplicados evitados. Solo nivel **comuna** y «<10» en grupos pequeños. Incluye comerciantes registrados (informales frente a formales) |
| 2 | Filtra por entidad y tipo de apoyo | Se actualizan los indicadores, las barras por tipo y entidad, y presupuesto vs. entregado por programa |
| 3 | Toca «Mapa» | El mapa coroplético carga solo al abrirlo |
| 4 | «Descargar datos abiertos (CSV)» | CSV agregado sin datos personales |

## Flujo 8: Carga masiva de un lote (Vista 2.4) · Must (es la misma vía con la que se cargan los datos sintéticos)
- **Usuario demo**: `funcionario.pereira@demo.gov.co`

| # | Acción del usuario | Resultado esperado |
|---|---|---|
| 1 | «Cargar archivo» → «Descargar plantilla» | Excel con listas desplegables y una hoja de instrucciones |
| 2 | Sube `demo_pereira_lote.csv` (50 filas, columnas «CEDULA» y «Nro documento») | El sistema sugiere la relación de columnas y la persona confirma |
| 3 | Revisión | **50 filas: ✓ 45 listas · ✗ 2 con errores** (informe descargable) **· ! 3 posibles duplicados**, que se deciden fila por fila (excluir o justificar) |
| 4 | «Confirmar» | Folio de lote `LOTE-2026-0012`. El tablero refleja los registros |

## Flujo 9: Módulo satelital (opción A) · Could (primero en recortarse)
- **Usuario demo**: `control@demo.gov.co`

| # | Acción del usuario | Resultado esperado |
|---|---|---|
| 1 | En el tablero activa la capa satelital sobre Cali | Daño por comuna (5.146 edificios del Fondo Adaptación) y dispersión de recursos por afectado vs. índice 0–100. Comunas «para revisar» resaltadas y la etiqueta «Experimental» |

## Flujo 10: Validación de una entidad nueva (Vistas 2.2 y 3.5) · Could
- **Usuario demo**: `admin@demo.gov.co`

| # | Acción del usuario | Resultado esperado |
|---|---|---|
| 1 | Abre las entidades pendientes | Una fundación precargada en «Pendiente de validación», con NIT, certificado, ruta (A o B) y alcance |
| 2 | «Aprobar» | Estado «Validada». Su administrador ya puede invitar usuarios |
