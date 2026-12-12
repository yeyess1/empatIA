.PHONY: install dev migrate test

install:
	python3.12 -m venv .venv && .venv/bin/pip install -r requirements-dev.txt

dev:
	.venv/bin/uvicorn app.main:app --reload --port 8000

migrate:
	.venv/bin/alembic upgrade head

test:
	.venv/bin/pytest -q
