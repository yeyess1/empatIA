.PHONY: install dev migrate seed seed-demo seed-people comunas-reales ubicar export test openapi mcp

install:
	python3.12 -m venv .venv && .venv/bin/pip install -r requirements-dev.txt

dev:
	.venv/bin/uvicorn app.main:app --reload --port 8000

migrate:
	.venv/bin/alembic upgrade head

seed:
	.venv/bin/python -m scripts.seed_catalogs

seed-demo:
	.venv/bin/python -m scripts.seed_demo

seed-people:
	.venv/bin/python -m scripts.seed_people

# Polígonos oficiales de comunas (requiere geopandas de requirements-dev.txt)
comunas-reales:
	.venv/bin/python -m scripts.load_comunas_reales

ubicar:
	.venv/bin/python -m scripts.ubicar_comerciantes

# CSV de datos sintéticos en data/export/ (contiene cédulas sintéticas: no va a git)
export:
	.venv/bin/python -m scripts.export_sinteticos

test:
	.venv/bin/pytest -q

openapi:
	mkdir -p ../contracts
	.venv/bin/python -c "import json; from app.main import app; open('../contracts/openapi.json', 'w').write(json.dumps(app.openapi(), indent=2, ensure_ascii=False) + '\\n')"

# Servidor MCP por stdio (requirements-mcp.txt). Variables en mcp_server/README.md
mcp:
	.venv/bin/python -m mcp_server
