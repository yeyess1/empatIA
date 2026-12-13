#!/usr/bin/env bash
# Valida (y opcionalmente instala) agent-browser + su skill para el agente e2e-tester.
#
# Uso:
#   bash scripts/setup-agent-browser.sh --check   # solo valida. exit 0 = todo listo
#   bash scripts/setup-agent-browser.sh           # valida e instala lo que falte
#
# Códigos de salida:
#   0 listo | 1 falta algo (modo --check) o falló la instalación | 2 Node < 22 (requiere acción humana)
#
# Requisitos: Node >= 22 (agent-browser declara engines node >=22; el CLI `skills` tampoco corre en Node 18).
# No usa sudo: el CLI se instala con prefijo en ~/.local.

set -uo pipefail

CHECK_ONLY=0
[[ "${1:-}" == "--check" ]] && CHECK_ONLY=1

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
NPM_PREFIX="${HOME}/.local"
LOCAL_BIN="${HOME}/.local/bin"
# PATH tal como lo ve un agente (shell no interactivo, sin nvm): se usa en el paso 2b.
ORIG_PATH="${PATH}"
export PATH="${NPM_PREFIX}/bin:${PATH}"
# Shells no interactivos (agentes, IDE) no cargan nvm desde ~/.bashrc: cargarlo aquí si existe.
export NVM_DIR="${NVM_DIR:-$HOME/.nvm}"
if [[ -s "${NVM_DIR}/nvm.sh" ]]; then
  # shellcheck disable=SC1091
  . "${NVM_DIR}/nvm.sh" >/dev/null 2>&1 && nvm use default >/dev/null 2>&1 || true
fi

ok()   { printf '  \033[32m✔\033[0m %s\n' "$*"; }
bad()  { printf '  \033[31m✘\033[0m %s\n' "$*"; }
info() { printf '  · %s\n' "$*"; }

MISSING=0

# --- 1. Node >= 22 -----------------------------------------------------------
echo "[1/4] Node.js"
if ! command -v node >/dev/null 2>&1; then
  bad "Node no está instalado."
  NODE_MAJOR=0
else
  NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
fi
if (( NODE_MAJOR < 22 )); then
  bad "Se requiere Node >= 22 (actual: $(node -v 2>/dev/null || echo 'ninguno'))."
  if [[ -s "${NVM_DIR:-$HOME/.nvm}/nvm.sh" ]]; then
    info "Tienes nvm. Ejecuta:  nvm install 22 && nvm use 22   y vuelve a correr este script."
  else
    info "Instala nvm (sin sudo) y Node 22:"
    info "  curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.3/install.sh | bash"
    info "  source ~/.nvm/nvm.sh && nvm install 22 && nvm use 22"
  fi
  exit 2
fi
ok "Node $(node -v)"

# --- 2. CLI agent-browser ----------------------------------------------------
echo "[2/4] CLI agent-browser"
if command -v agent-browser >/dev/null 2>&1; then
  ok "agent-browser en $(command -v agent-browser)"
else
  bad "agent-browser no está instalado."
  MISSING=1
  if (( ! CHECK_ONLY )); then
    info "Instalando agent-browser en ${NPM_PREFIX} ..."
    if npm install -g --prefix "${NPM_PREFIX}" agent-browser; then
      ok "agent-browser instalado."
      MISSING=0
      info "Asegúrate de tener ${NPM_PREFIX}/bin en tu PATH (~/.bashrc)."
    else
      bad "Falló la instalación de agent-browser."; exit 1
    fi
  fi
fi

# --- 2b. Acceso sin nvm (shells no interactivos de los agentes) --------------
# Si agent-browser se instaló con el npm de nvm, los agentes no lo encuentran porque
# sus shells no cargan nvm. Se enlaza en ~/.local/bin, que sí suele estar en el PATH.
echo "[2b] agent-browser accesible sin cargar nvm"
if command -v agent-browser >/dev/null 2>&1; then
  if PATH="${ORIG_PATH}" command -v agent-browser >/dev/null 2>&1; then
    ok "Accesible en $(PATH="${ORIG_PATH}" command -v agent-browser)"
  elif (( CHECK_ONLY )); then
    bad "Solo está disponible cargando nvm; los agentes no lo verán."
    MISSING=1
  else
    AB_BIN="$(command -v agent-browser)"
    mkdir -p "${LOCAL_BIN}"
    if [[ "${AB_BIN}" != "${LOCAL_BIN}/agent-browser" ]] && ln -sfn "${AB_BIN}" "${LOCAL_BIN}/agent-browser"; then
      ok "Enlace creado: ${LOCAL_BIN}/agent-browser -> ${AB_BIN}"
    fi
    case ":${ORIG_PATH}:" in
      *":${LOCAL_BIN}:"*) ;;
      *) info "Agrega ${LOCAL_BIN} al PATH de tu shell de login (~/.profile):"
         info "  echo 'export PATH=\"\$HOME/.local/bin:\$PATH\"' >> ~/.profile   y abre una terminal nueva."
         info "(Si cambias de versión de Node con nvm, vuelve a correr este script para rehacer el enlace.)" ;;
    esac
  fi
else
  info "Omitido (no hay CLI)."
fi

# --- 3. Navegador (Chromium de agent-browser) --------------------------------
echo "[3/4] Navegador"
if command -v agent-browser >/dev/null 2>&1; then
  if timeout 60 agent-browser open about:blank >/dev/null 2>&1; then
    agent-browser close >/dev/null 2>&1 || true
    ok "El navegador arranca."
  else
    bad "El navegador no arranca (Chromium no descargado o faltan dependencias del sistema)."
    MISSING=1
    if (( ! CHECK_ONLY )); then
      info "Descargando Chromium: agent-browser install ..."
      if agent-browser install && timeout 60 agent-browser open about:blank >/dev/null 2>&1; then
        agent-browser close >/dev/null 2>&1 || true
        ok "Navegador listo."; MISSING=0
      else
        bad "Sigue sin arrancar. Probablemente faltan librerías del sistema."
        info "Ejecuta manualmente (pide sudo):  agent-browser install --with-deps"
        exit 1
      fi
    fi
  fi
else
  info "Omitido (no hay CLI)."
fi

# --- 4. Skill agent-browser --------------------------------------------------
echo "[4/4] Skill agent-browser"
SKILL_PATH=""
for d in "${REPO_ROOT}/.claude/skills/agent-browser" \
         "${REPO_ROOT}/.agents/skills/agent-browser" \
         "${HOME}/.claude/skills/agent-browser"; do
  if [[ -f "${d}/SKILL.md" ]]; then SKILL_PATH="${d}/SKILL.md"; break; fi
done

if [[ -n "${SKILL_PATH}" ]]; then
  ok "Skill en ${SKILL_PATH}"
else
  bad "Skill agent-browser no instalada."
  MISSING=1
  if (( ! CHECK_ONLY )); then
    info "Instalando skill (proyecto, Claude Code) ..."
    if (cd "${REPO_ROOT}" && npx -y skills add vercel-labs/agent-browser -a claude-code -y); then
      for d in "${REPO_ROOT}/.claude/skills/agent-browser" "${REPO_ROOT}/.agents/skills/agent-browser"; do
        [[ -f "${d}/SKILL.md" ]] && SKILL_PATH="${d}/SKILL.md" && break
      done
      if [[ -n "${SKILL_PATH}" ]]; then ok "Skill en ${SKILL_PATH}"; MISSING=0
      else bad "El comando terminó pero no encuentro SKILL.md."; exit 1; fi
    else
      bad "Falló la instalación no interactiva. Ejecuta a mano y elige Claude Code:"
      info "  npx skills add vercel-labs/agent-browser"
      exit 1
    fi
  fi
fi

echo
if (( MISSING )); then
  echo "RESULTADO: FALTAN COMPONENTES. Ejecuta: bash scripts/setup-agent-browser.sh"
  exit 1
fi
echo "RESULTADO: LISTO"
echo "SKILL_PATH=${SKILL_PATH}"
exit 0
