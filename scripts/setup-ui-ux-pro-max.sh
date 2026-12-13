#!/usr/bin/env bash
# Valida (y opcionalmente instala) la skill ui-ux-pro-max que usa el frontend.
# Se instala a nivel de usuario (~/.claude/skills), no se copia al repo.
#
# Uso:
#   bash scripts/setup-ui-ux-pro-max.sh --check   # solo valida. exit 0 = lista
#   bash scripts/setup-ui-ux-pro-max.sh           # valida e instala si falta
#
# Códigos de salida:
#   0 lista | 1 falta (modo --check) o falló la instalación | 2 falta Node >= 22 o Python 3 (acción humana)
#
# Fuente: https://github.com/nextlevelbuilder/ui-ux-pro-max-skill
# Requisitos: Node >= 22 (CLI `skills`) para instalar; Python 3 sin dependencias para usar sus scripts.

set -uo pipefail

CHECK_ONLY=0
[[ "${1:-}" == "--check" ]] && CHECK_ONLY=1

SKILL="ui-ux-pro-max"
SOURCE="nextlevelbuilder/ui-ux-pro-max-skill"
REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

export NVM_DIR="${NVM_DIR:-$HOME/.nvm}"
if [[ -s "${NVM_DIR}/nvm.sh" ]]; then
  # shellcheck disable=SC1091
  . "${NVM_DIR}/nvm.sh" >/dev/null 2>&1 && nvm use default >/dev/null 2>&1 || true
fi

ok()   { printf '  \033[32m✔\033[0m %s\n' "$*"; }
bad()  { printf '  \033[31m✘\033[0m %s\n' "$*"; }
info() { printf '  · %s\n' "$*"; }

find_skill() {
  for d in "${HOME}/.claude/skills/${SKILL}" "${REPO_ROOT}/.claude/skills/${SKILL}"; do
    if [[ -f "${d}/SKILL.md" && -f "${d}/scripts/search.py" ]]; then echo "${d}"; return 0; fi
  done
  return 1
}

# --- 1. Python 3 (los scripts de la skill lo requieren) ----------------------
echo "[1/2] Python 3"
PY="$(command -v python3 || command -v python || true)"
if [[ -z "${PY}" ]]; then
  bad "Python 3 no está instalado (la skill ejecuta scripts/search.py)."
  info "Instálalo: sudo apt install python3"
  exit 2
fi
ok "$(${PY} -V)"

# --- 2. Skill ------------------------------------------------------------------
echo "[2/2] Skill ${SKILL}"
if SKILL_DIR="$(find_skill)"; then
  ok "Skill en ${SKILL_DIR}"
else
  bad "Skill ${SKILL} no instalada."
  if (( CHECK_ONLY )); then
    echo; echo "RESULTADO: FALTA. Ejecuta: bash scripts/setup-ui-ux-pro-max.sh"; exit 1
  fi
  if ! command -v node >/dev/null 2>&1 || (( $(node -p 'process.versions.node.split(".")[0]') < 22 )); then
    bad "Se requiere Node >= 22 para instalarla (actual: $(node -v 2>/dev/null || echo 'ninguno'))."
    info "nvm install 22 && nvm alias default 22   y vuelve a correr este script."
    exit 2
  fi
  info "Instalando ${SOURCE} a nivel de usuario (Claude Code) ..."
  if npx -y skills add "${SOURCE}" --skill "${SKILL}" -g -a claude-code -y && SKILL_DIR="$(find_skill)"; then
    ok "Skill en ${SKILL_DIR}"
  else
    bad "Falló la instalación no interactiva. Ejecuta a mano y elige Claude Code + global:"
    info "  npx skills add ${SOURCE} -g"
    exit 1
  fi
fi

# Prueba de humo: el buscador corre con la librería estándar.
if "${PY}" "${SKILL_DIR}/scripts/search.py" "dashboard" --domain style -n 1 >/dev/null 2>&1; then
  ok "scripts/search.py responde"
else
  bad "scripts/search.py falla al ejecutarse."
  info "Reinstala: npx skills add ${SOURCE} --skill ${SKILL} -g -a claude-code -y"
  exit 1
fi

echo
echo "RESULTADO: LISTO"
echo "SKILL_PATH=${SKILL_DIR}/SKILL.md"
exit 0
