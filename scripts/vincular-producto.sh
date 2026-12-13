#!/usr/bin/env bash
# Vincula las herramientas del equipo (este repo) dentro del repo de producto.
#
# El repo de producto (p. ej. yeyess1/empatIA) solo versiona código. Los agentes,
# reglas, coordinación y docs de producto viven aquí y se enlazan por symlink, así:
#   - hay una sola copia (lo que se edite desde el repo de producto cae en este repo);
#   - git del repo de producto nunca los ve (se agregan a .git/info/exclude, que no se commitea).
#
# Uso:  bash scripts/vincular-producto.sh <ruta-al-repo-de-producto>
#       (si no existe, clona https://github.com/yeyess1/empatIA.git en esa ruta)
set -euo pipefail

TOOLS="$(cd "$(dirname "$0")/.." && pwd)"
PRODUCT_URL="${PRODUCT_URL:-https://github.com/yeyess1/empatIA.git}"
DEST="${1:?Uso: bash scripts/vincular-producto.sh <ruta-al-repo-de-producto>}"

if [ ! -d "$DEST/.git" ]; then
  echo "→ Clonando $PRODUCT_URL en $DEST"
  git clone "$PRODUCT_URL" "$DEST"
fi
DEST="$(cd "$DEST" && pwd)"

# Rutas de herramientas (relativas a la raíz de ambos repos)
LINKS=(
  .claude
  .mcp.json
  CLAUDE.md
  COORDINATION.md
  skills-lock.json
  docs
  scripts
  backend/AGENTS.md
  backend/CLAUDE.md
  frontend/AGENTS.md
  frontend/CLAUDE.md
)

EXCLUDE="$DEST/.git/info/exclude"
mkdir -p "$(dirname "$EXCLUDE")"; touch "$EXCLUDE"
grep -q '# herramientas-equipo' "$EXCLUDE" || printf '\n# herramientas-equipo (symlinks a govtechackaton; ver scripts/vincular-producto.sh)\n' >> "$EXCLUDE"

for p in "${LINKS[@]}"; do
  src="$TOOLS/$p"; dst="$DEST/$p"
  [ -e "$src" ] || { echo "  · omitido (no existe en herramientas): $p"; continue; }
  mkdir -p "$(dirname "$dst")"
  if [ -L "$dst" ]; then
    ln -sfn "$src" "$dst"
  elif [ -e "$dst" ]; then
    echo "  ⚠ $p ya existe en el repo de producto y no es symlink: no se toca"; continue
  else
    ln -s "$src" "$dst"
  fi
  grep -qxF "/$p" "$EXCLUDE" || echo "/$p" >> "$EXCLUDE"
  echo "  ✔ $p"
done

echo
echo "Listo. Verificación (no debe listar ninguno de los enlaces):"
git -C "$DEST" status --short | grep -E "$(printf '%s|' "${LINKS[@]}" | sed 's/|$//; s/\./\\./g')" || echo "  ✔ git del repo de producto no ve las herramientas"
echo
echo "Secretos: copia tu backend/.env y frontend/.env.local al repo de producto (están en .gitignore)."
