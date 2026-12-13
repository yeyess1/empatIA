# 00 · Reto

## Enunciado oficial (entidad y problema)
**«Apoyos que se pueden seguir» · Transparencia · MinTIC.** Enlace: https://hack.usecroma.com/retos/apoyos-que-se-pueden-seguir

Después del sismo, los vendedores y comerciantes informales de Manizales, Pereira y Cali perdieron puntos de venta, inventario y clientes. Cada ciudad levantó su propio registro de afectados, y las ayudas de alcaldías, Gobierno nacional y privados no se cruzan entre sí. Hoy nadie puede ver quién recibió qué. Unas personas reciben dos veces y a otras no les llega nada.

**¿Cómo puede la tecnología hacer más transparente y verificable la entrega de apoyos a los comerciantes informales afectados por el sismo?**

Qué busca el jurado (ficha oficial):
- Hace visible y verificable qué apoyos se entregaron, sin exponer datos personales. Lo que se publica va agregado o anonimizado.
- Ayuda a que los apoyos no se dupliquen y lleguen a quien todavía no ha recibido nada.
- Funciona en celulares de gama baja con poca conectividad, y la puede usar alguien con pocas habilidades digitales.

## Modalidad de evaluación
**Nadie presenta en persona.** Dos jurados expertos por track evalúan el **video** y el **prototipo** de cada equipo, por su cuenta y sin nosotros presentes.

## Entregables
| Entregable | Tipo | Notas / responsable |
|---|---|---|
| **Video** | Obligatorio | **De 1 a 1,5 minutos**, con pitch y demo. Guion en `02-solucion.md` (§ MVP, prioridades y guion del video) y `05-pitch.md`. |
| **Link del producto** | Obligatorio | URL pública donde el jurado puede ver y **probar** el prototipo sin ayuda. Ver `docs/despliegue.md`. |
| **Publicación en LinkedIn o X** | Obligatorio | Según `02-solucion.md`. |
| Pitch deck | Opcional | Diapositivas del pitch. |
| Documentos de investigación | Opcional | Evidencia del problema, datos, viabilidad (`01-problema.md`, `06-viabilidad.md`). |

## Criterios de evaluación
| Criterio | Peso | Pregunta del jurado | Cómo lo cubrimos |
|---|---|---|---|
| **Impacto público** | 30% | ¿Qué tanto del problema resuelve y a cuántas personas les sirve? | Cifras en `01-problema.md` + métricas visibles en el tablero |
| **Solución técnica** | 25% | ¿El prototipo funciona y está bien construido? | URL estable + e2e modo jurado |
| **Innovación** | 20% | ¿Qué aporta de nuevo frente a cómo se resuelve hoy? | Chat asistido, ciudadano como verificador («No lo recibí»), módulo satelital |
| **Viabilidad** | 15% | ¿La entidad podría usarlo de verdad, con su tecnología y sus reglas? | `06-viabilidad.md` |
| **Pitch** | 10% | ¿El video deja claro qué hace y que funciona? | Guion de 60–90 s |

### Implicaciones para el producto (no negociables)
1. **El jurado prueba solo**: acceso en 1 clic sin registro ("Entrar como ciudadano / funcionario de demo"), guía breve en pantalla y datos ya cargados. Nada de pantallas vacías.
2. **La URL debe vivir días después** de la entrega: despliegue estable, keep-alive de Supabase, sin push a `main` tras entregar.
3. **Impacto público (30%)**: la app muestra cifras de alcance (personas, municipios, dinero, brecha), no solo el pitch.
4. **Solución técnica (25%)**: el flujo completo funciona en la URL pública, sin pantallas vacías ni botones muertos.
5. **Innovación (20%)**: se nota lo que no existe hoy: el ciudadano confirma o disputa lo registrado a su nombre.
6. **Viabilidad (15%)**: mostrar que encaja con la tecnología y normas de la entidad (ver `06-viabilidad.md`).
7. **Pitch (10%)**: el video de 1 a 1,5 min deja claro qué hace y que funciona.

## Track / reto elegido
Track **Transparencia · MinTIC**, reto «Apoyos que se pueden seguir». Producto: **EmpatIA**.

## Horarios clave
- Inicio: sábado 12/12/2026, 1:00 p. m. (hora Colombia)
- Checkpoints / mentorías: 
- Entrega (video + link): 
