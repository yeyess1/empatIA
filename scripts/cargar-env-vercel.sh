#!/usr/bin/env bash
# Carga en Vercel (production y preview) las variables del backend desde backend/.env,
# sin mostrar valores. Excluye DATABASE_URL_DIRECT (solo local) y las vacías.
# Lo ejecuta el HUMANO (los agentes no manejan valores del .env):
#   bash scripts/cargar-env-vercel.sh [ruta-al-backend]   (por defecto ../empatIA/backend)
set -uo pipefail
source ~/.nvm/nvm.sh >/dev/null 2>&1 || true

BACKEND="${1:-$(cd "$(dirname "$0")/../../empatIA/backend" && pwd)}"
cd "$BACKEND" || { echo "No existe $BACKEND"; exit 1; }
[ -f .env ] || { echo "Falta $BACKEND/.env"; exit 1; }
[ -f ../.vercel/repo.json ] || [ -f .vercel/project.json ] || { echo "Proyecto no enlazado con Vercel"; exit 1; }

VARS="DATABASE_URL SUPABASE_URL SUPABASE_PUBLISHABLE_KEY SUPABASE_SECRET_KEY ALLOWED_ORIGINS HMAC_SECRET ENCRYPTION_KEY"

while IFS= read -r line || [ -n "$line" ]; do
  line="${line%$'\r'}"
  case "$line" in ''|\#*) continue ;; esac
  k="${line%%=*}"; v="${line#*=}"
  case " $VARS " in *" $k "*) ;; *) continue ;; esac
  v="${v%\"}"; v="${v#\"}"
  [ -z "$v" ] && { echo "VACÍA (no cargada): $k"; continue; }
  for e in production preview; do
    if printf '%s' "$v" | vercel env add "$k" "$e" --sensitive --yes --force >/dev/null 2>&1; then
      echo "ok    $k ($e)"
    else
      echo "FALLO $k ($e)"
    fi
  done
done < .env

echo; vercel env ls
