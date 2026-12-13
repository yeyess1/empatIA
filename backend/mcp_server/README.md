# Servidor MCP de EmpatIA

Puerta 3 de la integración (Vista 2.4b de `docs/producto/02-solucion.md`): permite que una entidad
(alcaldía o fundación) cargue entregas y revise solicitudes **con un agente de IA** (Claude Desktop,
Claude Code u otro cliente MCP).

Es un **envoltorio delgado de la API REST**: cada herramienta llama a un endpoint de
`contracts/openapi.json` con el usuario de la entidad, así que aplican las mismas reglas, los mismos
permisos y la misma bitácora que en la pantalla web. Corre en la máquina de la entidad por **stdio**;
no se publica en Vercel.

## Herramientas

| Herramienta | Endpoint | Qué hace |
|---|---|---|
| `mi_entidad()` | `GET /api/v1/mi-entidad` | Encabezado legal, convenio y programas abiertos (el `id` del programa es el `programa_id`) |
| `validar_lote(csv_texto, programa_id?, mapeo_columnas?)` | `POST /api/v1/lotes` | Vista previa del lote: folio, totales, mapeo usado y sugerido, filas con error y posibles duplicados (documento enmascarado). No registra nada |
| `confirmar_lote(lote_id, decisiones?)` | `POST /api/v1/lotes/{id}/confirmar` | Registra las entregas. Decisión por duplicado: `{"row", "action": "exclude"\|"register", "justification"}` |
| `listar_solicitudes(estado?, limite?)` | `GET /api/v1/bandeja/solicitudes` | Bandeja de solicitudes de la entidad |
| `ver_ficha(folio)` | `GET /api/v1/solicitudes/{folio}/ficha` | Ficha del caso, con la traza del chat si existe |
| `decidir_solicitud(folio, decision, motivo?, lista_verificacion?)` | `POST /api/v1/solicitudes/{folio}/revision` | `approve`, `reject` (exige motivo) o `request_info` |

El agente puede convertir un Excel o un formato propio a CSV y proponer `mapeo_columnas`
(`{columna de EmpatIA: encabezado del archivo}`); si no lo envía, EmpatIA sugiere uno por similitud
de nombres. `validar_lote` envía un `Idempotency-Key` derivado del contenido: repetir la llamada con
el mismo archivo devuelve el mismo lote. Los errores de la API llegan al agente con el `detail` en
español (p. ej. «No encontramos esa solicitud en los programas de su entidad. (HTTP 404)»).

## Privacidad

- El servidor no guarda nada. Las cédulas viajan a la API por TLS y el HMAC lo calcula EmpatIA;
  la entidad nunca recibe la clave. Las respuestas traen el documento enmascarado (`CC ****8003`).
- Los logs van a stderr (stdout es el canal MCP) y nunca incluyen tokens ni contraseñas.
- El agente solo propone: confirmar un lote o decidir una solicitud lo aprueba la persona funcionaria.

## Variables de entorno

| Variable | Ejemplo |
|---|---|
| `EMPATIA_API_URL` | `https://empatia-api.vercel.app` (por defecto) o `http://localhost:8000` |
| `EMPATIA_EMAIL` | usuario de la entidad en Supabase Auth (rol `entity_operator` o `entity_admin`) |
| `EMPATIA_PASSWORD` | su contraseña |
| `SUPABASE_URL` | `https://<ref>.supabase.co` |
| `SUPABASE_PUBLISHABLE_KEY` | `sb_publishable_...` (llave pública) |

El servidor inicia sesión con el *password grant* de Supabase Auth en la primera llamada y renueva
el token cuando vence (ante un 401 reintenta una vez).

## Cómo correrlo

```bash
cd backend
.venv/bin/pip install -r requirements-mcp.txt   # mcp==2.3.0 (SDK oficial) + httpx
make mcp                                        # o: .venv/bin/python -m mcp_server
```

Prueba sin red: `.venv/bin/pytest tests/test_mcp_server.py`.

## Configuración en un cliente MCP

Claude Desktop (`claude_desktop_config.json`) o Claude Code (`.mcp.json`):

```json
{
  "mcpServers": {
    "empatia": {
      "command": "/ruta/a/empatIA/backend/.venv/bin/python",
      "args": ["-m", "mcp_server"],
      "cwd": "/ruta/a/empatIA/backend",
      "env": {
        "EMPATIA_API_URL": "https://empatia-api.vercel.app",
        "EMPATIA_EMAIL": "funcionario@alcaldia.gov.co",
        "EMPATIA_PASSWORD": "********",
        "SUPABASE_URL": "https://<ref>.supabase.co",
        "SUPABASE_PUBLISHABLE_KEY": "sb_publishable_..."
      }
    }
  }
}
```

Si el cliente no admite `cwd`, use `"args": ["-m", "mcp_server"]` con `"PYTHONPATH": "/ruta/a/empatIA/backend"` en `env`.

## Ejemplo de conversación

> **Funcionaria:** Carga este Excel de entregas de la Alcaldía (`entregas_noviembre.xlsx`).
>
> **Agente:** *(llama a `mi_entidad`)* Veo el programa «Reactívate Pereira – Capital de trabajo».
> Convertí el Excel a CSV; la columna «Nro Cedula Beneficiario» corresponde al número de documento.
> *(llama a `validar_lote` con `programa_id` y `mapeo_columnas={"numero_documento": "Nro Cedula Beneficiario"}`)*
> Lote **LOTE-2026-0120**: 3 filas, 2 listas y 1 con error (fila 4, CC \*\*\*\*8003: «El valor debe ser
> mayor que cero»). No hay posibles duplicados. ¿Confirmo las 2 entregas válidas?
>
> **Funcionaria:** Sí, confirma.
>
> **Agente:** *(llama a `confirmar_lote` con el `id` del lote)* Listo: 2 entregas registradas. La fila con
> error no se cargó; corrígela y súbela en otro lote.
