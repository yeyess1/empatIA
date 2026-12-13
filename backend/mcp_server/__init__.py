"""Servidor MCP de EmpatIA (puerta 3 de la Vista 2.4b): envoltorio delgado de la API REST.

Corre en la máquina de la entidad (stdio). No guarda datos: cada herramienta llama a la API con
el usuario de la entidad, así que aplican las mismas reglas, permisos y bitácora.
"""

from mcp_server.server import mcp

__all__ = ["mcp"]
