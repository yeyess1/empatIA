"""Servidor MCP (mcp_server/): expone las 6 herramientas con sus esquemas. Sin red ni BD."""

import asyncio

import pytest

pytest.importorskip("mcp", reason="instalar requirements-mcp.txt")

from mcp import Client  # noqa: E402

from mcp_server.server import mcp  # noqa: E402

EXPECTED = {"mi_entidad", "validar_lote", "confirmar_lote", "listar_solicitudes", "ver_ficha", "decidir_solicitud"}


def _tools():
    async def run():
        async with Client(mcp) as client:
            return (await client.list_tools()).tools

    return {t.name: t for t in asyncio.run(run())}


def test_exposes_six_tools_with_schemas():
    tools = _tools()
    assert set(tools) == EXPECTED
    for tool in tools.values():
        assert tool.description and tool.input_schema["type"] == "object"

    lote = tools["validar_lote"].input_schema
    assert lote["required"] == ["csv_texto"]
    assert {"csv_texto", "programa_id", "mapeo_columnas"} <= set(lote["properties"])

    assert tools["confirmar_lote"].input_schema["required"] == ["lote_id"]
    assert tools["ver_ficha"].input_schema["required"] == ["folio"]

    decision = tools["decidir_solicitud"].input_schema
    assert set(decision["required"]) == {"folio", "decision"}
    assert decision["properties"]["decision"]["enum"] == ["approve", "reject", "request_info"]

    assert "estado" in tools["listar_solicitudes"].input_schema["properties"]
    assert tools["mi_entidad"].input_schema.get("required", []) == []


def test_missing_config_returns_spanish_error(monkeypatch):
    for var in ("EMPATIA_EMAIL", "EMPATIA_PASSWORD", "SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY"):
        monkeypatch.delenv(var, raising=False)

    async def run():
        async with Client(mcp) as client:
            return await client.call_tool("mi_entidad", {})

    result = asyncio.run(run())
    assert result.is_error
    assert "Falta configurar el servidor MCP" in result.content[0].text
