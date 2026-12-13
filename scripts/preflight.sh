#!/usr/bin/env bash
# Verifica que la máquina tenga todo lo que el proyecto necesita (tecnologías, skills, agentes,
# entorno de backend/frontend y CLIs de despliegue). Solo lee: no instala ni modifica nada.
# Lo ejecuta el agente `orquestador` al iniciar cada sesión.
#
# Uso:
#   bash scripts/preflight.sh            # chequeo rápido (sin red ni navegador, < 5 s)
#   bash scripts/preflight.sh --full     # además: arranque del navegador y sesiones de vercel/gh (red)
#   bash scripts/preflight.sh --zona backend|frontend|producto|arquitecto   # solo lo de esa zona + base
#
# Salida: una línea por chequeo (✔ ok · ✘ bloquea · ⚠ recomendado · · informativo) y un RESUMEN.
# Códigos: 0 sin bloqueos | 1 hay bloqueos (ver líneas ✘ y su "→ arreglo").
# Nunca imprime valores de variables de entorno, solo si están o no.

set -uo pipefail

FULL=0; ZONA="todas"
while (( $# )); do
  case "$1" in
    --full) FULL=1 ;;
    --zona) ZONA="${2:-todas}"; shift ;;
    -h|--help) sed -n '2,13p' "$0"; exit 0 ;;
  esac
  shift
done

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "${REPO_ROOT}" || exit 1

# Shells no interactivos (agentes) no cargan nvm: cargarlo para ver el Node real.
export NVM_DIR="${NVM_DIR:-$HOME/.nvm}"
if [[ -s "${NVM_DIR}/nvm.sh" ]]; then
  # shellcheck disable=SC1091
  . "${NVM_DIR}/nvm.sh" >/dev/null 2>&1 && nvm use default >/dev/null 2>&1 || true
fi
export PATH="${HOME}/.local/bin:${PATH}"

BLOCK=0; WARN=0
ok()   { printf '  \033[32m✔\033[0m %s\n' "$*"; }
bad()  { printf '  \033[31m✘\033[0m %s\n' "$1"; [[ -n "${2:-}" ]] && printf '      → %s\n' "$2"; BLOCK=$((BLOCK+1)); }
warn() { printf '  \033[33m⚠\033[0m %s\n' "$1"; [[ -n "${2:-}" ]] && printf '      → %s\n' "$2"; WARN=$((WARN+1)); }
info() { printf '  · %s\n' "$*"; }
has()  { command -v "$1" >/dev/null 2>&1; }
want() { [[ "${ZONA}" == "todas" ]] || [[ " $* " == *" ${ZONA} "* ]]; }

# Compara las claves de un .env.example con las del .env real (sin leer ni mostrar valores).
check_env() {  # $1 = ejemplo, $2 = real, $3 = zona
  local example="$1" real="$2" missing=()
  if [[ ! -f "${example}" ]]; then info "$3: aún no hay ${example}"; return; fi
  if [[ ! -f "${real}" ]]; then bad "$3: falta ${real}" "cp ${example} ${real} y pedir los valores al dueño de la zona"; return; fi
  while IFS= read -r key; do
    grep -qE "^${key}=.+" "${real}" || missing+=("${key}")
  done < <(grep -oE '^[A-Z_][A-Z0-9_]*' "${example}" | sort -u)
  if (( ${#missing[@]} )); then
    warn "$3: ${real} sin valor para: ${missing[*]}" "pedir los valores al dueño de la zona (nunca commitearlos)"
  else
    ok "$3: ${real} completo frente a ${example}"
  fi
}

echo "Preflight · zona: ${ZONA}$( (( FULL )) && echo ' · completo')"

# --- 1. Base (todas las zonas) ----------------------------------------------
echo "[1] Herramientas base"
has git && ok "git $(git --version | awk '{print $3}')" || bad "git no está instalado" "sudo apt install git"
if has node; then
  NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
  (( NODE_MAJOR >= 22 )) && ok "Node $(node -v)" || bad "Node $(node -v) < 22" "nvm install 22 && nvm alias default 22"
else
  bad "Node no está instalado" "instalar nvm y luego: nvm install 22"
fi
if git -C "${REPO_ROOT}" rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  ok "Repositorio git (rama $(git branch --show-current 2>/dev/null || echo '?'))"
  git remote get-url origin >/dev/null 2>&1 && ok "Remoto origin configurado" \
    || warn "Sin remoto origin" "git remote add origin <url-del-repo>"
else
  warn "La carpeta aún no es un repositorio git" "git init && git remote add origin <url> (lo hace el arquitecto)"
fi

# --- 2. Agentes y skills del proyecto --------------------------------------
echo "[2] Agentes y skills (.claude/)"
for f in CLAUDE.md COORDINATION.md backend/AGENTS.md frontend/AGENTS.md; do
  [[ -f "$f" ]] || bad "Falta ${f}" "restaurarlo desde main"
done
if [[ -f skills-lock.json ]] && has node; then
  missing_skills="$(node -e '
    const fs=require("fs");
    const s=Object.keys(JSON.parse(fs.readFileSync("skills-lock.json","utf8")).skills||{});
    console.log(s.filter(n=>!fs.existsSync(`.claude/skills/${n}/SKILL.md`)).join(" "));')"
  total="$(node -p 'Object.keys(require("./skills-lock.json").skills||{}).length')"
  [[ -z "${missing_skills}" ]] && ok "${total} skills de skills-lock.json instaladas" \
    || bad "Skills sin SKILL.md: ${missing_skills}" "git checkout -- .claude/skills  (o: npx skills add <fuente>)"
else
  warn "No se pudo leer skills-lock.json"
fi
for f in .claude/agents/*.md; do
  name="$(basename "$f" .md)"
  # skills declaradas en el frontmatter (líneas "  - x" bajo "skills:")
  declared="$(awk '/^---$/{n++; next} n==1 && /^skills:/{s=1; next} n==1 && s && /^  - /{print $2; next} n==1 && s{s=0}' "$f")"
  miss=""
  for s in ${declared}; do [[ -f ".claude/skills/${s}/SKILL.md" ]] || miss+=" ${s}"; done
  [[ -z "${miss}" ]] && ok "Agente ${name}${declared:+ (skills: $(echo ${declared} | tr ' ' ','))}" \
    || bad "Agente ${name}: skills inexistentes:${miss}" "instalar la skill o quitarla del frontmatter"
done

# --- 3. Backend -------------------------------------------------------------
if want backend arquitecto; then
  echo "[3] Backend (FastAPI + Supabase/PostGIS)"
  has python3.12 && ok "Python $(python3.12 -V | awk '{print $2}')" || bad "Falta Python 3.12" "sudo apt install python3.12 python3.12-venv"
  has make && ok "make" || bad "Falta make" "sudo apt install make"
  if [[ -f backend/requirements.txt ]]; then
    if [[ -x backend/.venv/bin/python ]]; then
      ok "Entorno virtual backend/.venv"
      for pkg in fastapi uvicorn sqlalchemy alembic pytest; do
        backend/.venv/bin/python -c "import ${pkg}" 2>/dev/null || { warn "Falta el paquete ${pkg} en .venv" "cd backend && .venv/bin/pip install -r requirements-dev.txt"; break; }
      done
    else
      bad "No existe backend/.venv" "cd backend && python3.12 -m venv .venv && .venv/bin/pip install -r requirements-dev.txt"
    fi
  else
    info "backend/ aún no inicializado (sin requirements.txt)"
  fi
  check_env backend/.env.example backend/.env backend
  has psql && ok "psql (cliente PostgreSQL)" || info "psql no instalado (opcional)"
  has supabase && ok "Supabase CLI" || info "Supabase CLI no instalada (opcional; se usa el panel web o la skill supabase)"
fi

# --- 4. Frontend ------------------------------------------------------------
if want frontend arquitecto; then
  echo "[4] Frontend (Next.js)"
  has npm && ok "npm $(npm -v)" || bad "Falta npm" "viene con Node 22 (nvm install 22)"
  if [[ -f frontend/package.json ]]; then
    [[ -d frontend/node_modules ]] && ok "Dependencias instaladas (frontend/node_modules)" \
      || bad "Faltan dependencias del frontend" "cd frontend && npm install"
  else
    info "frontend/ aún no inicializado (sin package.json)"
  fi
  check_env frontend/.env.example frontend/.env.local frontend
  # Skill de diseño a nivel de usuario (no va en el repo): se instala con su script.
  if bash scripts/setup-ui-ux-pro-max.sh --check >/dev/null 2>&1; then ok "Skill ui-ux-pro-max (usuario)"
  else bad "Skill ui-ux-pro-max no instalada" "bash scripts/setup-ui-ux-pro-max.sh"; fi
fi

# --- 5. QA: navegador para agentes -------------------------------------------
if want backend frontend arquitecto; then
  echo "[5] QA (agent-browser para el e2e-tester)"
  if (( FULL )); then
    if bash scripts/setup-agent-browser.sh --check >/dev/null 2>&1; then ok "agent-browser listo (CLI, navegador y skill)"
    else bad "agent-browser incompleto" "bash scripts/setup-agent-browser.sh"; fi
  else
    if PATH="${HOME}/.local/bin:/usr/local/bin:/usr/bin:/bin" command -v agent-browser >/dev/null 2>&1; then
      ok "agent-browser $(agent-browser --version 2>/dev/null | awk '{print $NF}') accesible sin nvm (navegador no probado; usar --full)"
    elif has agent-browser; then
      warn "agent-browser solo visible cargando nvm" "bash scripts/setup-agent-browser.sh  (crea el enlace en ~/.local/bin)"
    else
      bad "agent-browser no instalado" "bash scripts/setup-agent-browser.sh"
    fi
  fi
fi

# --- 6. Despliegue (arquitecto / deployer) -----------------------------------
if want arquitecto; then
  echo "[6] Despliegue (Vercel, GitHub)"
  if has vercel; then
    ok "Vercel CLI $(vercel --version 2>/dev/null | tail -1)"
    if (( FULL )); then
      vercel whoami >/dev/null 2>&1 && ok "Sesión de Vercel activa" || warn "Sin sesión de Vercel" "el humano ejecuta: ! vercel login"
    fi
  else
    warn "Falta Vercel CLI" "npm i -g vercel"
  fi
  if has gh; then
    ok "GitHub CLI"
    if (( FULL )); then
      gh auth status >/dev/null 2>&1 && ok "Sesión de gh activa" || warn "Sin sesión de gh" "el humano ejecuta: ! gh auth login"
    fi
  else
    info "GitHub CLI no instalada (opcional)"
  fi
  has cloudflared && ok "cloudflared (plan C)" || info "cloudflared no instalado (solo plan C de emergencia)"
fi

# --- 7. Producto ---------------------------------------------------------------
if want producto arquitecto; then
  echo "[7] Producto (docs/producto)"
  for f in 00-reto 01-problema 02-solucion 03-flujos-demo 04-datos 05-pitch 06-viabilidad; do
    p="docs/producto/${f}.md"
    if [[ ! -f "$p" ]]; then warn "Falta ${p}"; continue; fi
    # campos sin llenar: "- Campo: ", última celda de tabla vacía, ítem numerado vacío
    fields="$(grep -cE '^- [^:]+: *$|\| *\| *$|^[0-9]+\. *$' "$p")"
    # secciones (##) sin contenido antes de la siguiente sección (comentarios no cuentan)
    sections="$(awk '/^##/{if(h&&!c)e++; h=1; c=0; next} /^[[:space:]]*$|^[[:space:]]*<!--.*-->[[:space:]]*$/{next} {c=1} END{if(h&&!c)e++; print e+0}' "$p")"
    if (( fields + sections >= 3 )); then warn "${p}: por completar (${sections} secciones vacías, ${fields} campos vacíos)"
    else ok "${p}"; fi
  done
fi

echo
if (( BLOCK )); then
  echo "RESUMEN: ✘ ${BLOCK} bloqueo(s) · ⚠ ${WARN} aviso(s). Resolver los ✘ antes de construir."
  exit 1
fi
echo "RESUMEN: ✔ sin bloqueos · ⚠ ${WARN} aviso(s)."
exit 0
