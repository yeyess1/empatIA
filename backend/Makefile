.PHONY: install dev migrate seed seed-demo seed-people test openapi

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

test:
	.venv/bin/pytest -q

openapi:
	mkdir -p ../contracts
	.venv/bin/python -c "import json; from app.main import app; open('../contracts/openapi.json', 'w').write(json.dumps(app.openapi(), indent=2, ensure_ascii=False) + '\\n')"
