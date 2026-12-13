"""Servidor MCP de EmpatIA: 6 herramientas que llaman a la API REST con el usuario de la entidad.

Configuración (variables de entorno):
    EMPATIA_API_URL           URL de la API (por defecto https://empatia-api.vercel.app)
    EMPATIA_EMAIL             usuario de la entidad en Supabase Auth
    EMPATIA_PASSWORD          su contraseña
    SUPABASE_URL              p. ej. https://<ref>.supabase.co
    SUPABASE_PUBLISHABLE_KEY  llave pública (sb_publishable_...) para el inicio de sesión

Privacidad: no guarda nada en disco. Las cédulas viajan a la API por TLS y el HMAC lo calcula
EmpatIA. Los logs van a stderr (stdout es el canal MCP) y nunca incluyen tokens ni contraseñas.
"""

from __future__ import annotations

import hashlib
import json
import logging
import os
import sys
import time
from typing import Any, Literal

import httpx
from mcp.server.mcpserver import MCPServer
from mcp.server.mcpserver.exceptions import ToolError

log = logging.getLogger("empatia.mcp")

DEFAULT_API_URL = "https://empatia-api.vercel.app"
TIMEOUT_S = 60.0

SolicitudEstado = Literal[
    "received", "missing_evidence", "in_review", "info_pending", "approved", "rejected", "delivered"
]

INSTRUCTIONS = """\
Herramientas de EmpatIA para una entidad (alcaldía o fundación) que entrega apoyos a comerciantes
afectados por el sismo. Todo pasa por la API de EmpatIA con el usuario de la entidad: mismas
reglas, permisos y bitácora que la pantalla web.

Flujo de carga masiva de entregas:
1. `mi_entidad` para conocer los programas abiertos (su `id` es el `programa_id`).
2. `validar_lote` con el CSV (si el usuario trae un Excel u otro formato, conviértalo a CSV y
   proponga `mapeo_columnas`). Devuelve una vista previa: NO registra nada todavía.
3. Muestre al usuario los errores y los posibles duplicados; para cada duplicado pregunte si se
   excluye o se registra de todas formas (con justificación).
4. `confirmar_lote` solo cuando el usuario lo apruebe explícitamente.

Flujo de revisión: `listar_solicitudes` → `ver_ficha` → `decidir_solicitud` (la decisión la toma
la persona funcionaria; el agente no decide por su cuenta).
Nunca muestre cédulas completas: la API ya devuelve el documento enmascarado.
"""


class EmpatiaClient:
    """Cliente HTTP mínimo: inicia sesión con Supabase Auth y renueva el token si vence (401)."""

    def __init__(self) -> None:
        self.api_url = os.environ.get("EMPATIA_API_URL", DEFAULT_API_URL).rstrip("/")
        self._token: str | None = None
        self._expires_at = 0.0

    async def _login(self) -> str:
        missing = [v for v in ("EMPATIA_EMAIL", "EMPATIA_PASSWORD", "SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY")
                   if not os.environ.get(v)]
        if missing:
            raise ToolError("Falta configurar el servidor MCP: defina " + ", ".join(missing) + ".")
        url = os.environ["SUPABASE_URL"].rstrip("/") + "/auth/v1/token?grant_type=password"
        key = os.environ["SUPABASE_PUBLISHABLE_KEY"]
        try:
            async with httpx.AsyncClient(timeout=TIMEOUT_S) as http:
                r = await http.post(
                    url,
                    headers={"apikey": key, "Content-Type": "application/json"},
                    json={"email": os.environ["EMPATIA_EMAIL"], "password": os.environ["EMPATIA_PASSWORD"]},
                )
        except httpx.HTTPError as exc:
            raise ToolError(f"No pudimos conectar con el servicio de inicio de sesión ({type(exc).__name__}).") from exc
        if r.status_code != 200:
            raise ToolError("No pudimos iniciar sesión en EmpatIA: revise EMPATIA_EMAIL y EMPATIA_PASSWORD.")
        data = r.json()
        self._token = data["access_token"]
        # Renovar un minuto antes de que venza.
        self._expires_at = time.time() + float(data.get("expires_in", 3600)) - 60
        log.info("Sesión iniciada en EmpatIA")
        return self._token

    async def _auth_header(self, force: bool = False) -> dict[str, str]:
        if force or self._token is None or time.time() >= self._expires_at:
            await self._login()
        return {"Authorization": f"Bearer {self._token}", "User-Agent": "empatia-mcp/0.1"}

    async def request(self, method: str, path: str, **kwargs: Any) -> Any:
        extra_headers = kwargs.pop("headers", {})
        async with httpx.AsyncClient(base_url=self.api_url, timeout=TIMEOUT_S) as http:
            for attempt in (0, 1):
                headers = {**await self._auth_header(force=attempt == 1), **extra_headers}
                try:
                    r = await http.request(method, path, headers=headers, **kwargs)
                except httpx.HTTPError as exc:
                    raise ToolError(
                        f"No pudimos conectar con la API de EmpatIA en {self.api_url} ({type(exc).__name__})."
                    ) from exc
                if r.status_code == 401 and attempt == 0:
                    log.info("Token vencido o rechazado: se renueva la sesión y se reintenta una vez")
                    continue
                break
        if r.status_code >= 400:
            raise ToolError(_error_message(r))
        return r.json()


def _error_message(r: httpx.Response) -> str:
    """Devuelve el `detail` de la API (ya en español) sin datos de la petición."""
    try:
        detail = r.json().get("detail")
    except (ValueError, AttributeError):
        detail = None
    if isinstance(detail, str):
        return f"{detail} (HTTP {r.status_code})"
    if isinstance(detail, list):
        parts = []
        for err in detail:
            loc = ".".join(str(p) for p in err.get("loc", []) if p not in ("body", "query", "path"))
            parts.append(f"{loc}: {err.get('msg')}" if loc else str(err.get("msg")))
        return "Datos no válidos: " + "; ".join(parts) + f" (HTTP {r.status_code})"
    return f"La API de EmpatIA respondió con error HTTP {r.status_code}."


client = EmpatiaClient()
mcp = MCPServer(name="empatia", title="EmpatIA", instructions=INSTRUCTIONS, version="0.1.0")


@mcp.tool()
async def mi_entidad() -> dict[str, Any]:
    """Datos de la entidad del usuario: nombre, base legal, convenio y programas abiertos.

    Úsela primero: el `id` de cada programa es el `programa_id` que acepta `validar_lote`.
    """
    return await client.request("GET", "/api/v1/mi-entidad")


@mcp.tool()
async def validar_lote(
    csv_texto: str,
    programa_id: str | None = None,
    mapeo_columnas: dict[str, str | None] | None = None,
) -> dict[str, Any]:
    """Valida un lote de entregas de apoyos y devuelve la VISTA PREVIA (todavía no registra nada).

    - `csv_texto`: contenido CSV con encabezado, separado por `;` o `,` (máx. 5.000 filas). Si el
      usuario tiene un Excel u otro formato propio, conviértalo a CSV antes de llamar. Escriba las
      cédulas como texto (sin puntos decimales ni notación científica).
    - `programa_id`: id de un programa de `mi_entidad` (programa por defecto de las filas).
    - `mapeo_columnas`: {columna de EmpatIA: encabezado del archivo}. Columnas de EmpatIA:
      tipo_documento, numero_documento*, fecha_expedicion, tipo_apoyo*, valor*, fecha_entrega*,
      municipio*, zona*, comuna, barrio, comprobante, programa, consent_medium, consent_date,
      consent_support_code (* obligatorias). Si se omite, EmpatIA sugiere el mapeo por similitud
      de nombres; revise `suggested_mapping` y `unmapped_headers` y vuelva a validar con un mapeo
      propuesto si hace falta.

    Devuelve: id y folio del lote, totales (ok, error, duplicate), mapeo usado y sugerido, filas
    con error y posibles duplicados (documento enmascarado). Para registrar, llame a
    `confirmar_lote` con el `id` solo cuando el usuario lo apruebe.
    """
    content = csv_texto.encode("utf-8")
    mapping_json = json.dumps(mapeo_columnas, ensure_ascii=False, sort_keys=True) if mapeo_columnas else None
    # Idempotencia: el mismo archivo con el mismo programa y mapeo devuelve el mismo lote.
    digest = hashlib.sha256(content + b"\x00" + (programa_id or "").encode() + b"\x00"
                            + (mapping_json or "").encode()).hexdigest()
    data: dict[str, str] = {}
    if programa_id:
        data["program_id"] = programa_id
    if mapping_json:
        data["column_mapping"] = mapping_json
    return await client.request(
        "POST", "/api/v1/lotes",
        files={"archivo": ("lote-mcp.csv", content, "text/csv")},
        data=data,
        headers={"Idempotency-Key": f"mcp-{digest[:48]}"},
    )


@mcp.tool()
async def confirmar_lote(lote_id: str, decisiones: list[dict[str, Any]] | None = None) -> dict[str, Any]:
    """Confirma un lote validado: registra las entregas en EmpatIA. Esta acción NO se deshace.

    Llámela solo con aprobación explícita del usuario. `lote_id` es el `id` que devolvió
    `validar_lote`. `decisiones` lleva una decisión por cada posible duplicado:
    {"row": <número de fila>, "action": "exclude" | "register", "justification": "..."}.
    `register` exige justificación (la verá el ente de control). Los duplicados sin decisión se
    excluyen y las filas con error nunca se registran.
    """
    return await client.request(
        "POST", f"/api/v1/lotes/{lote_id}/confirmar", json={"decisions": decisiones or []}
    )


@mcp.tool()
async def listar_solicitudes(estado: SolicitudEstado | None = None, limite: int = 50) -> dict[str, Any]:
    """Bandeja de solicitudes de apoyo de la entidad (documento enmascarado).

    `estado` filtra: received (recibida), missing_evidence (faltan pruebas), in_review (en
    revisión), info_pending (se pidió información), approved, rejected, delivered. `limite` 1–500.
    """
    params: dict[str, Any] = {"limit": max(1, min(limite, 500))}
    if estado:
        params["estado"] = estado
    return await client.request("GET", "/api/v1/bandeja/solicitudes", params=params)


@mcp.tool()
async def ver_ficha(folio: str) -> dict[str, Any]:
    """Ficha completa de una solicitud: registro del comerciante, verificaciones, relato, traza
    del chat (si la solicitud se hizo por chat), lista de verificación, línea de tiempo y
    revisiones previas. La consulta queda en el log de visualizaciones de la entidad.
    """
    return await client.request("GET", f"/api/v1/solicitudes/{folio}/ficha")


@mcp.tool()
async def decidir_solicitud(
    folio: str,
    decision: Literal["approve", "reject", "request_info"],
    motivo: str | None = None,
    lista_verificacion: dict[str, bool] | None = None,
) -> dict[str, Any]:
    """Registra la decisión de la entidad sobre una solicitud. Úsela solo cuando la persona
    funcionaria haya decidido.

    - `decision`: approve (aprobar), reject (rechazar; exige `motivo`), request_info (pedir
      información al comerciante; `motivo` le explica qué falta).
    - `lista_verificacion` (opcional): {existed_before, damage_visible, evidence_matches,
      support_fits} → true/false, según la ficha.
    """
    body: dict[str, Any] = {"decision": decision, "reason": motivo, "checklist": lista_verificacion or {}}
    return await client.request("POST", f"/api/v1/solicitudes/{folio}/revision", json=body)


def main() -> None:
    logging.basicConfig(stream=sys.stderr, level=logging.INFO, format="%(asctime)s %(name)s %(message)s")
    # httpx registra la URL de cada petición; se silencia para no ensuciar los logs.
    logging.getLogger("httpx").setLevel(logging.WARNING)
    mcp.run("stdio")


if __name__ == "__main__":
    main()
