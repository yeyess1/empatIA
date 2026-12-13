"""Semilla de demostración: entidades, convenios (Ruta A), programas y usuarios demo (idempotente).

- Entidades: upsert por NIT (ficticios, con dígito de verificación DIAN válido), is_synthetic=true.
- Convenios: upsert por número. Programas (con su oferta: monto, cupos, comunas, vigencia):
  upsert por (entidad, nombre).
- Usuarios: Supabase Auth vía Admin API (email confirmado; si ya existe se reutiliza su id) + fila en
  app_user con rol y entidad. La contraseña sale de DEMO_USER_PASSWORD (entorno o backend/.env);
  si no está definida, se omiten los usuarios y se avisa. Nunca se imprime.
- NO carga personas ni entregas (van por la vía de lotes, con el módulo de cifrado).

Uso (desde backend/):  make seed-demo   o   .venv/bin/python -m scripts.seed_demo
Requiere haber corrido antes `make seed` (municipios). Usa DATABASE_URL_DIRECT (session pooler).
"""

import sys
from datetime import date

import httpx
from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy import create_engine, text
from sqlalchemy.pool import NullPool

from app.core.config import BACKEND_DIR, settings


class DemoSettings(BaseSettings):
    model_config = SettingsConfigDict(env_file=BACKEND_DIR / ".env", env_file_encoding="utf-8", extra="ignore")
    DEMO_USER_PASSWORD: str = ""


def nit_dv(base: str) -> str:
    """Dígito de verificación del NIT (algoritmo DIAN, módulo 11)."""
    weights = (3, 7, 13, 17, 19, 23, 29, 37, 41, 43, 47, 53, 59, 67, 71)
    total = sum(int(d) * w for d, w in zip(reversed(base), weights))
    r = total % 11
    return str(11 - r if r > 1 else r)


def nit(base: str) -> str:
    return f"{base}-{nit_dv(base)}"


PEREIRA = "Alcaldía de Pereira"
MANIZALES = "Alcaldía de Manizales"
CALI = "Alcaldía de Santiago de Cali"
FUND_EJEMPLO = "Fundación Ejemplo"
FUND_Z = "Fundación Z"
PROCURADURIA = "Procuraduría Provincial de Pereira"
PLATFORM = "EmpatIA Plataforma"
FUND_MANOS = "Fundación Manos Unidas"

# nombre: (nit, kind, legal_route, data_controller, validation_status, municipality_code)
ENTITIES = {
    PEREIRA: (nit("891480999"), "public", None, PEREIRA, "validated", "66001"),
    MANIZALES: (nit("890801999"), "public", None, MANIZALES, "validated", "17001"),
    CALI: (nit("890399999"), "public", None, CALI, "validated", "76001"),
    FUND_EJEMPLO: (nit("900845123"), "foundation", "A", PEREIRA, "validated", "66001"),
    FUND_Z: (nit("901276540"), "foundation", "A", PEREIRA, "validated", "66001"),
    PROCURADURIA: (nit("899999119"), "control_body", None, PROCURADURIA, "validated", "66001"),
    PLATFORM: (nit("901999001"), "platform", None, PLATFORM, "validated", None),
    FUND_MANOS: (nit("901534872"), "foundation", "B", FUND_MANOS, "pending", "66001"),
}

# número: (privada, pública, desde, hasta, municipios, tipos de apoyo)
AGREEMENTS = {
    "045-2026": (FUND_EJEMPLO, PEREIRA, date(2026, 8, 15), date(2027, 3, 31),
                 ["66001"], ["transfer", "working_capital", "humanitarian_kit"]),
    "051-2026": (FUND_Z, PEREIRA, date(2026, 9, 1), date(2027, 3, 31),
                 ["66001"], ["transfer", "humanitarian_kit"]),
}

# (entidad, nombre, fuente de financiación, presupuesto COP, tipos de apoyo, municipios)
PROGRAMS = [
    (PEREIRA, "Reactívate Pereira – Capital de trabajo",
     "Recursos propios – Fondo de Gestión del Riesgo de Desastres de Pereira", 1_500_000_000,
     ["working_capital"], ["66001"]),
    (PEREIRA, "Kit humanitario de emergencia Pereira",
     "Fondo de Gestión del Riesgo de Desastres de Pereira", 350_000_000, ["humanitarian_kit"], ["66001"]),
    (MANIZALES, "Auxilio de arriendo Manizales",
     "Fondo Municipal de Gestión del Riesgo de Manizales", 600_000_000, ["rent"], ["17001"]),
    (CALI, "Cali Reactiva – Reparación de locales",
     "Recursos propios – Distrito de Santiago de Cali", 900_000_000, ["repair"], ["76001"]),
    (FUND_EJEMPLO, "Fundación Ejemplo – Transferencia solidaria Pereira",
     "Donaciones privadas (convenio N.° 045-2026)", 400_000_000, ["transfer"], ["66001"]),
    (FUND_EJEMPLO, "Fundación Ejemplo – Kit de reactivación para comerciantes",
     "Donaciones privadas (convenio N.° 045-2026)", 150_000_000, ["humanitarian_kit"], ["66001"]),
    (FUND_EJEMPLO, "Fundación Ejemplo – Capital semilla",
     "Donaciones privadas (convenio N.° 045-2026)", 300_000_000, ["working_capital"], ["66001"]),
    (FUND_Z, "Fundación Z – Apoyo económico a comerciantes",
     "Donaciones privadas (convenio N.° 051-2026)", 250_000_000, ["transfer"], ["66001"]),
]

# Oferta publicable (Flujo 11). nombre: (monto por persona COP, cupos, desde, hasta,
# (municipio, nombres de comuna) o None = todo el municipio). cupos <= presupuesto / monto.
PROGRAM_OFFERS = {
    "Reactívate Pereira – Capital de trabajo": (1_000_000, 1_500, date(2026, 10, 1), date(2027, 3, 31), None),
    "Kit humanitario de emergencia Pereira": (
        250_000, 1_400, date(2026, 9, 15), date(2027, 1, 31), ("66001", ["Cuba", "Ferrocarril", "Centro"])),
    "Auxilio de arriendo Manizales": (357_000, 1_600, date(2026, 10, 1), date(2027, 2, 28), None),
    "Cali Reactiva – Reparación de locales": (3_000_000, 300, date(2026, 11, 1), date(2027, 4, 30), None),
    "Fundación Ejemplo – Transferencia solidaria Pereira": (
        500_000, 800, date(2026, 9, 1), date(2027, 3, 31), None),
    "Fundación Ejemplo – Kit de reactivación para comerciantes": (
        300_000, 500, date(2026, 10, 15), date(2027, 2, 28), None),
    "Fundación Ejemplo – Capital semilla": (1_500_000, 200, date(2026, 11, 1), date(2027, 3, 31), None),
    "Fundación Z – Apoyo económico a comerciantes": (400_000, 600, date(2026, 9, 15), date(2027, 3, 31), None),
}

# email: (entidad, rol)
USERS = {
    "funcionario.pereira@demo.gov.co": (PEREIRA, "entity_operator"),
    "funcionario.manizales@demo.gov.co": (MANIZALES, "entity_operator"),
    "funcionario.cali@demo.gov.co": (CALI, "entity_operator"),
    "ana@fundacionejemplo.org": (FUND_EJEMPLO, "entity_operator"),
    "operador@fundacionz.org": (FUND_Z, "entity_operator"),
    "control@demo.gov.co": (PROCURADURIA, "control"),
    "admin@demo.gov.co": (PLATFORM, "platform_admin"),
}

UPSERT_ENTITY = text("""
    INSERT INTO entity (nit, name, kind, legal_route, data_controller, validation_status,
                        municipality_code, is_synthetic)
    VALUES (:nit, :name, :kind, :legal_route, :data_controller, :validation_status, :municipality_code, true)
    ON CONFLICT (nit) DO UPDATE SET
        name = EXCLUDED.name, kind = EXCLUDED.kind, legal_route = EXCLUDED.legal_route,
        data_controller = EXCLUDED.data_controller, validation_status = EXCLUDED.validation_status,
        municipality_code = EXCLUDED.municipality_code, is_synthetic = true, updated_at = now()
    RETURNING id
""")

UPDATE_AGREEMENT = text("""
    UPDATE agreement SET private_entity_id = :private_id, public_entity_id = :public_id,
        valid_from = :valid_from, valid_to = :valid_to, scope_municipalities = :municipalities,
        scope_support_types = :support_types, status = 'active', updated_at = now()
    WHERE number = :number
""")
INSERT_AGREEMENT = text("""
    INSERT INTO agreement (private_entity_id, public_entity_id, number, valid_from, valid_to,
                           scope_municipalities, scope_support_types, status)
    VALUES (:private_id, :public_id, :number, :valid_from, :valid_to, :municipalities, :support_types, 'active')
""")

UPDATE_PROGRAM = text("""
    UPDATE program SET funding_source = :funding_source, budget_cop = :budget_cop,
        support_types = :support_types, municipalities = :municipalities, is_open = true,
        amount_per_person_cop = :amount, slots = :slots, comuna_ids = :comuna_ids,
        valid_from = :valid_from, valid_to = :valid_to, updated_at = now()
    WHERE entity_id = :entity_id AND name = :name
""")
INSERT_PROGRAM = text("""
    INSERT INTO program (entity_id, name, funding_source, budget_cop, support_types, municipalities, is_open,
                         amount_per_person_cop, slots, comuna_ids, valid_from, valid_to)
    VALUES (:entity_id, :name, :funding_source, :budget_cop, :support_types, :municipalities, true,
            :amount, :slots, :comuna_ids, :valid_from, :valid_to)
""")
COMUNA_IDS = text("""
    SELECT id FROM comuna WHERE municipality_code = :municipality_code AND name = ANY(:names) ORDER BY code
""")

UPSERT_APP_USER = text("""
    INSERT INTO app_user (id, email, entity_id, role, active)
    VALUES (:id, :email, :entity_id, :role, true)
    ON CONFLICT (id) DO UPDATE SET
        email = EXCLUDED.email, entity_id = EXCLUDED.entity_id, role = EXCLUDED.role,
        active = true, updated_at = now()
""")


def upsert_by_update(conn, update, insert, params) -> None:
    """Upsert sin unique en la BD: intenta UPDATE y, si no tocó filas, INSERT."""
    if conn.execute(update, params).rowcount == 0:
        conn.execute(insert, params)


def seed_catalog_rows(conn) -> dict[str, str]:
    missing = {e[5] for e in ENTITIES.values() if e[5]} - set(
        conn.scalars(text("SELECT divipola_code FROM municipality")).all()
    )
    if missing:
        sys.exit(f"Faltan municipios {sorted(missing)}: corre primero `make seed`.")

    ids = {}
    for name, (nit_, kind, route, controller, status, muni) in ENTITIES.items():
        ids[name] = conn.scalar(UPSERT_ENTITY, {
            "nit": nit_, "name": name, "kind": kind, "legal_route": route, "data_controller": controller,
            "validation_status": status, "municipality_code": muni,
        })

    for number, (private, public, valid_from, valid_to, munis, types) in AGREEMENTS.items():
        upsert_by_update(conn, UPDATE_AGREEMENT, INSERT_AGREEMENT, {
            "number": number, "private_id": ids[private], "public_id": ids[public],
            "valid_from": valid_from, "valid_to": valid_to, "municipalities": munis, "support_types": types,
        })

    for entity, name, source, budget, types, munis in PROGRAMS:
        amount, slots, valid_from, valid_to, comunas = PROGRAM_OFFERS[name]
        comuna_ids = None
        if comunas:
            muni, names = comunas
            comuna_ids = list(conn.scalars(COMUNA_IDS, {"municipality_code": muni, "names": names}).all())
            if len(comuna_ids) != len(names):
                sys.exit(f"Faltan comunas {names} de {muni}: corre primero `make seed`.")
        upsert_by_update(conn, UPDATE_PROGRAM, INSERT_PROGRAM, {
            "entity_id": ids[entity], "name": name, "funding_source": source, "budget_cop": budget,
            "support_types": types, "municipalities": munis, "amount": amount, "slots": slots,
            "comuna_ids": comuna_ids, "valid_from": valid_from, "valid_to": valid_to,
        })
    return ids


def ensure_auth_users(password: str, entity_ids: dict[str, str]) -> dict[str, str]:
    """Crea o actualiza los usuarios en Supabase Auth. Devuelve email -> id."""
    if not settings.SUPABASE_URL or not settings.SUPABASE_SECRET_KEY:
        sys.exit("Faltan SUPABASE_URL o SUPABASE_SECRET_KEY en backend/.env.")
    key = settings.SUPABASE_SECRET_KEY
    headers = {"apikey": key, "Authorization": f"Bearer {key}"}
    base = settings.SUPABASE_URL.rstrip("/") + "/auth/v1/admin/users"

    with httpx.Client(headers=headers, timeout=30) as client:
        existing: dict[str, str] = {}
        page = 1
        while True:
            resp = client.get(base, params={"page": page, "per_page": 1000})
            resp.raise_for_status()
            users = resp.json().get("users", [])
            existing.update({u["email"].lower(): u["id"] for u in users if u.get("email")})
            if len(users) < 1000:
                break
            page += 1

        result = {}
        for email, (entity, role) in USERS.items():
            body = {
                "password": password,
                "email_confirm": True,
                "app_metadata": {"role": role, "entity_id": str(entity_ids[entity])},
                "user_metadata": {"entity_name": entity},
            }
            if email in existing:
                resp = client.put(f"{base}/{existing[email]}", json=body)
                action = "actualizado"
            else:
                resp = client.post(base, json={"email": email, **body})
                action = "creado"
            if resp.is_error:
                # Sin eco del body enviado (lleva la contraseña): solo el mensaje del servidor.
                sys.exit(f"Error de Auth con {email}: HTTP {resp.status_code} {resp.json().get('msg', '')}")
            result[email] = resp.json()["id"]
            print(f"  usuario {email}: {action}")
    return result


def main() -> None:
    password = DemoSettings().DEMO_USER_PASSWORD
    engine = create_engine(settings.database_url_direct, poolclass=NullPool)

    with engine.begin() as conn:
        entity_ids = seed_catalog_rows(conn)

    if password:
        user_ids = ensure_auth_users(password, entity_ids)
        with engine.begin() as conn:
            for email, (entity, role) in USERS.items():
                conn.execute(UPSERT_APP_USER, {
                    "id": user_ids[email], "email": email, "entity_id": entity_ids[entity], "role": role,
                })
    else:
        print("AVISO: DEMO_USER_PASSWORD no está definida: se OMITIERON los usuarios demo "
              "(Supabase Auth y app_user). Defínela en backend/.env y vuelve a correr `make seed-demo`.")

    with engine.connect() as conn:
        for table in ("entity", "agreement", "program", "app_user"):
            print(f"{table}: {conn.scalar(text(f'SELECT count(*) FROM {table}'))} filas")


if __name__ == "__main__":
    main()
