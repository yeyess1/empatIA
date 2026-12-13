# 04 · Datos y fuentes

> Borrador del 2026-12-10. Prioridad: **fuentes oficiales**.
> Estado del enlace:
> - ✅ **verificado**: abierto el 2026-12-10 con respuesta HTTP 200 y contenido revisado.
> - 🔎 **por curar**: no se pudo verificar automáticamente (Cloudflare, captcha o bloqueo); el equipo lo revisa a mano.
>
> **Ninguna fuente pública trae datos por persona sobre quién recibió qué apoyo.** Esos datos solo existen en las bases internas de cada entidad. Por eso la demo usa datos sintéticos de personas (ver al final).

## 1. Afectación por el sismo (base para el % de afectados atendidos)
| Fuente | URL | Formato | CRS | Licencia | Tamaño | Uso en el producto | Enlace | Estado |
|---|---|---|---|---|---|---|---|---|
| **RUD – Registro Único de Damnificados, reporte «SISMO – 2026»** (UNGRD) | https://rud.gestiondelriesgo.gov.co/home/home.php → menú *Reportes* → *SISMO – 2026* (botón «Exportar a Excel») | Tabla HTML / Excel | — (código de municipio) | Pública institucional | 412 municipios | Denominador por municipio: familias, personas y viviendas | ✅ | extraído (copia local temporal en el scratchpad); **por cargar** |
| Portal UNGRD (entrada al RUD) | https://portal.gestiondelriesgo.gov.co/ | Web | — | — | — | Referencia institucional | ✅ | referencia |
| Emergencias UNGRD V2 (histórico) | https://www.datos.gov.co/resource/2343-nuqp.json | JSON (API de datos.gov.co) | — | Datos abiertos | 6.506 filas | Contexto histórico. **Termina el 31/12/2025, no incluye el sismo** | ✅ | descartado para el MVP |

## 2. Geografía base
| Fuente | URL | Formato | CRS | Licencia | Tamaño | Uso en el producto | Enlace | Estado |
|---|---|---|---|---|---|---|---|---|
| **MGN Integrado – nivel Municipio, versión 2018** (DANE, publicado por MinTIC) | https://www.datos.gov.co/d/6uvd-cu4d → servicio https://cdge.dane.gov.co/maps/f7beef6101024ec694e9c2ed81e837b1 | Servicio ArcGIS | por confirmar (pasar a 4326) | Datos abiertos | ~1.120 polígonos | Polígonos de municipios para el mapa regional | ✅ (ficha) · 🔎 (servicio DANE) | por cargar |
| DIVIPOLA – códigos de municipios (DANE) | https://www.datos.gov.co/d/gdxc-w37w | CSV / API | — | Datos abiertos | — | Unir el RUD y los registros con los polígonos | ✅ (catálogo) | por cargar |
| Geoportal DANE – descarga del MGN | https://geoportal.dane.gov.co/ | Web | — | — | — | Fuente original del MGN | 🔎 (bloquea acceso automático) | por curar |

## 3. Daño satelital en Cali (MinTIC / Fondo Adaptación)
| Fuente | URL | Formato | CRS | Licencia | Tamaño | Uso en el producto | Enlace | Estado |
|---|---|---|---|---|---|---|---|---|
| **Impacto Satelital en Edificaciones por Terremoto. Cali 2026** | Ficha: https://www.datos.gov.co/dataset/Impacto-Satelital-en-Edificaciones-por-Terremoto-C/5vy8-gpw8/about_data · GeoJSON: https://datos-fondoadaptacion.opendata.arcgis.com/api/download/v1/items/27d97ef98cae4f4eb841e6aa281c1176/geojson?layers=0 · Servicio: https://services3.arcgis.com/Hf3YbZrlZ0OA2COM/arcgis/rest/services/Impacto_Satelital_en_Edificaciones_por_Terremoto_Cali_2026/FeatureServer/0 | GeoJSON / CSV / SHP / KML | **EPSG:4326** | Datos abiertos | 5.146 edificios · 4,8 MB | Capa F10 e **etiquetas para F12**. Campos: comuna, barrio, predio, `NPISOS`, `Indice_Escombros`, `Estado_Estructural` (4 clases) | ✅ | por cargar |
| Nivel de Alteración por Lote Catastral Post-Terremoto. Cali 2026 | Ficha: https://www.datos.gov.co/dataset/Nivel-de-Alteraci-n-por-Lote-Catastral-Post-Terrem/t4vp-5bvq/about_data · GeoJSON: https://datos-fondoadaptacion.opendata.arcgis.com/api/download/v1/items/3f1a1a55577f4aa594317130b65d5aef/geojson?layers=0 | GeoJSON / CSV / SHP | EPSG:4326 | Datos abiertos | 3,9 MB | Índice de alteración por predio | ✅ | opcional |
| Evaluación satelital de daños, Cali (estándar Copernicus EMS) | https://www.datos.gov.co/d/t4a6-bsnm | Mapa web ArcGIS | — | Datos abiertos | — | Referencia visual | ✅ | referencia |

**Fechas:** las capas de impacto son del 03/09/2026 y las de evaluación del 15–16/10/2026; las fichas se editaron el 25/11/2026.

## 4. Imágenes satelitales y etiquetas para el modelo (F12, experimental)
| Fuente | URL | Formato | CRS | Licencia | Tamaño | Uso en el producto | Enlace | Estado |
|---|---|---|---|---|---|---|---|---|
| **Planet Disaster Data – Colombia Earthquake 2026-08-10** | https://source.coop/planet/disasterdata/colombia-earthquake-2026-08-10 | Catálogo STAC + imágenes COG | UTM / 4326 | **CC-BY-NC-4.0** | Varios GB | Antes: mosaico de ~4,8 m. Después: SkySat de 0,8 m en Cali (11/08), PlanetScope de ~3 m en Risaralda y Valle, Quibdó, Buenaventura | ✅ | por evaluar |
| ↳ SkySat Cali, después del sismo (11/08/2026) | https://source.coop/planet/disasterdata/colombia-earthquake-2026-08-10/post-event/skysat-2026-08-11 | COG | — | CC-BY-NC-4.0 | 3 escenas | Imagen «después» de Cali (inclinada 25–28°) | ✅ | por evaluar |
| ↳ Mosaico antes del sismo, 2.º trimestre de 2026 | https://source.coop/planet/disasterdata/colombia-earthquake-2026-08-10/pre-event/basemap-2026q2 | COG | — | CC-BY-NC-4.0 | 93 piezas | Imagen «antes» | ✅ | por evaluar |
| ↳ PlanetScope después del sismo (10/08/2026) | https://source.coop/planet/disasterdata/colombia-earthquake-2026-08-10/post-event/planetscope-2026-08-10 | COG | — | CC-BY-NC-4.0 | 57 escenas | Cubre Pereira y Manizales (~3 m, sirve por zona, no por edificio) | ✅ | por evaluar |
| **Vantor (antes Maxar) Open Data – Colombia-Earthquake-Aug-2026** | https://registry.opendata.aws/vantor-open-data/ · `s3://vantor-opendata/events/Colombia-Earthquake-Aug-2026/` (sin cuenta AWS: `aws s3 ls --no-sign-request …`) | COG + JSON (STAC) | — | **CC-BY-NC-4.0** | por confirmar | Alta resolución antes y después. Fuente candidata para Pereira | ✅ (registro y carpeta del evento) | por evaluar |
| Catálogo comunitario GEE – Colombia Earthquake 2026 | https://gee-community-catalog.org/projects/colombia_eq_2026/ | Google Earth Engine | — | según la fuente | — | Acceso alternativo a Vantor/Planet desde GEE o Colab | ✅ | referencia |
| **Copernicus EMS – EMSR916** (mapas de daños, incluye Pereira) | https://mapping.emergency.copernicus.eu/activations/EMSR916/ | Vectores (pestaña *Download Products*) | 4326 | Copernicus (uso libre con atribución) | 7 zonas · 14 mapas | **Etiquetas de validación** hechas por expertos para Pereira | ✅ (página) · 🔎 (descarga por zona) | por curar |
| HOT/OSM – activación del sismo | https://wiki.openstreetmap.org/wiki/Humanitarian_OSM_Team/Open_Mapping_Hub_-_Latin_America_and_The_Caribbean/Activations/2026_Colombia_Earthquake_Response | Wiki | — | — | — | Índice de recursos: Vantor, Microsoft, OpenAerialMap (IGAC) | ✅ | referencia |
| xView2 / xBD (modelo base de daños en edificios) | https://github.com/DIUx-xView/xView2_baseline · https://xview2.org/ | Código + pesos | — | según el repositorio | — | Modelo preentrenado para afinar | ✅ | por evaluar |

**Ojo con la licencia CC-BY-NC:** sirve para el hackatón y en principio para uso público no comercial. Para producción hay que confirmarla con la entidad.

## 5. Contexto MinTIC (pitch y viabilidad, no alimenta la app)
| Fuente | URL | Formato | Uso | Enlace |
|---|---|---|---|---|
| Diagnóstico de afectación – Terremoto 10 de agosto (MinTIC) | https://www.datos.gov.co/stories/s/Diagnostico-afectaci-n-Terremoto-10-de-agosto/3ecv-f9rp | Página narrativa | Pertinencia: MinTIC ya trabaja el tema | ✅ |
| Resultados de la encuesta a entidades (409 respuestas) | https://www.datos.gov.co/d/v3tn-7h59 | Tabla / API | Argumento de baja conectividad. **Trae nombre y correo de quien respondió: descartar esas columnas** | ✅ |

## 6. Normativa y programas (pitch, viabilidad, catálogo de apoyos)
| Fuente | URL | Uso | Enlace |
|---|---|---|---|
| Manual Operativo del Fondo Milagro (Fiducoldex, vigente desde el 28/10/2026) | https://fiducoldex.com.co/sites/default/files/pdf/2.%20Manual%20operativo.pdf | §15.3 control de duplicidades, §15.4 interoperabilidad, §36 publicidad | ✅ |
| PL 564/2026C «Subsidios transparentes» (SUTS) | https://www.camara.gov.co/wp-content/uploads/2026/05/proyectos-ley/documentos/proyecto-36082/P.L.564-2026SC-SUBSIDIOS-TRANSPARENTES.pdf | Alineación con el proyecto de ley de no duplicidad | ✅ |
| Renta Ciudadana – consulta de beneficiario (Prosperidad Social) | https://rentaciudadana.prosperidadsocial.gov.co/ | Referente de consulta: documento + fecha + captcha, o GOV.CO | ✅ |
| Más Familias en Acción – beneficiarios anonimizados (DPS) | https://www.datos.gov.co/d/xfif-myr2 | Ejemplo oficial de publicación agregada y anonimizada | ✅ |
| DANE EMICRON – vendedores ambulantes 2025 | https://www.dane.gov.co/files/operaciones/EMICRON/pres-EMICRONVendedoresAmbulantes-2025.pdf | Tamaño de la población objetivo | ✅ |
| Presidencia – creación del Fondo Milagro | https://www.presidencia.gov.co/prensa/Paginas/Gobierno-crea-el-Fondo-Milagro-para-atender-y-reconstruir-territorios-260910.aspx | 920 apoyos de $5M a comerciantes | 🔎 (captcha) |
| PNUD – evaluación RAPIDA del sismo | https://www.undp.org/latin-america/press-releases/rapida-assessment-colombia-earthquake-estimates-usd-132-billion-cop-421-trillion-structural-damage-and-generated-169 | Cifra de daño (USD 13.280 millones) para el pitch | 🔎 (bloqueo) |
| Ley 1581 de 2012, Ley 1712 de 2014, Código Electoral art. 213 | (agregar los enlaces oficiales de Función Pública / Secretaría del Senado) | Marco de datos personales y transparencia | 🔎 (pendiente) |

**Prensa (solo para calibrar las cifras sintéticas; reemplazar por fuente oficial si existe):**
- Pereira, $1M a vendedores inscritos en el RUVIP: https://www.eldiario.com.co/actualidad/alcaldia-dara-subsidios-de-arriendo-y-1-millon-a-vendedores-afectados-por-terremoto-en-pereira/ ✅
- Cali, fondo de $5.000M: https://occidente.co/cali/cali-prepara-ayudas-para-negocios-afectados-por-el-sismo-fondo-de-5-000-millones-microcreditos-y-alivios-tributarios/ ✅
- Manizales, apoyos a locales y arriendo: https://www.eje21.com.co/2026/11/manizales-comienza-a-entregar-ayudas-para-reparar-viviendas-y-negocios-afectados-por-el-terremoto/ 🔎
- Fondo Milagro sin listas públicas (denuncia de la Rep. Juvinao): https://cambiocolombia.com/poder/articulo/2026/11/menos-controles-para-gastar-la-plata-del-terremoto-lo-que-denuncia-juvinao-sobre-el-fondo-milagro 🔎

## 7. Fuentes descartadas y por qué
| Fuente | Motivo |
|---|---|
| Consulta del RUD por número de documento | Consultar documentos ajenos sería tratar datos personales sin autorización (Ley 1581). **No usar, ni a mano ni con scraping.** |
| Portales de consulta por cédula (Renta Ciudadana, Sisbén) | Solo sirven para el titular, con captcha o GOV.CO. Extraerlos es ilegal (Ley 1581 y Ley 1273) |
| Registro de vendedores informales de Cali (`seguridad.cali.gov.co:81/srvi`) | Fuera de línea desde el 21/10/2026 por un comunicado de seguridad de la Alcaldía; además tiene datos personales |
| Imágenes de Google Earth | Sus términos restringen la descarga masiva y los datos derivados; se actualizan de forma irregular |

## Datos sintéticos (demo)
- **Personas:** ~5.000 vendedores y comerciantes ficticios en Pereira, Cali y Manizales, más unos cientos en otros municipios del RUD.
  - Nombres tomados de listas de nombres comunes en Colombia.
  - **Cédulas ficticias** generadas en rangos marcados como sintéticos.
  - Cada registro lleva la marca `is_synthetic = true`.
- **Proporciones:** ajustadas al RUD por municipio y a las cifras públicas de los programas.
  - Pereira: ~3.000–5.000 apoyos de $1M.
  - Fondo Milagro: 920 apoyos de $5M.
  - Manizales: >3.000 auxilios de arriendo ($357.000).
  - Fundaciones: kits a ~3.500 familias.
- **Duplicados sembrados a propósito:** ~4 % entre entidades, para que el tablero y las alertas tengan contenido.
- **Personas sin ningún apoyo:** un grupo deliberado con solicitudes pendientes, para la métrica de brecha.
- **Entidades y base legal:** alcaldías y Fondo Milagro como `publica` (entregas con `funcion_legal`); Fundación Solidaria como `privada`, con un convenio de ejemplo con la Alcaldía de Pereira (`CONV-PEI-2026-007`) y el resto de sus entregas con autorización firmada (folio ficticio).
- **Generación:** un script versionado en `backend/scripts/`, que se puede volver a correr y produce siempre los mismos datos (semilla fija).

## Calidad y limitaciones conocidas
- El **RUD cuenta damnificados en general**, no solo vendedores informales. Como denominador es una aproximación; se presenta como «afectados registrados».
- Las cifras de prensa no coinciden entre fuentes (por ejemplo, Pereira entre 2.400 y 5.000 vendedores). Sirven solo para calibrar.
- **La capa de daños de Cali solo cubre el centro y alrededores** (comunas 3, 9, 10, 17–20). Sus etiquetas son automáticas (diferencias de textura), no inspección.
- La fecha de la imagen «antes» no coincide entre fichas (22/03/2026 frente a 26/09/2025).
- No hay imágenes públicas de alta resolución posteriores al 18/08/2026, así que el monitoreo de reconstrucción queda para la fase 2.
