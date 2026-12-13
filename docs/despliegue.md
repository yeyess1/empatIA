# Despliegue (Vercel + Supabase)

> Dueño: `deployer` / arquitecto. **Nunca** escribir valores de secretos en este archivo.
> Producción se publica **solo por push a `main`** (integración Git). No usar `vercel --prod` salvo emergencia autorizada por el arquitecto.

## Proyectos

| Pieza | Proyecto Vercel | Root Directory | Framework | Región | URL de producción | Estado |
|---|---|---|---|---|---|---|
| Backend FastAPI | `empatia-api` (`prj_sXvRlCVQAe5NumKLpUaksvnV5rIe`) | `backend` | FastAPI (zero-config, `app` en `backend/app/main.py`) | `iad1` (Supabase en us-east-1) | https://empatia-api.vercel.app | **Sano** (2026-12-12): deploy `dpl_21MFnZxTS1GVYqMDPYs7dGaYbPWE`, commit `9c29114` |
| Frontend Next.js | `empatia-web` | `frontend` | Next.js | `iad1` | https://empatia-web.vercel.app (esperada) | **Pendiente**: aún no hay app Next.js |

- Scope/team de Vercel: `yeiver-s-projects-0e0b428d`. En ese scope hay otros proyectos ajenos (`parchate-app`, `agente-bbva`, `frontend`, `parchate`): **no tocarlos**.
- Repo: `github.com/yeyess1/empatIA`, rama de producción `main`.
- Enlace local del CLI: `empatIA/.vercel/repo.json` (creado con `vercel link --repo`, ignorado por git). Mapea `backend` → `empatia-api`. Correr los comandos `vercel` desde `empatIA/backend/`.
- `backend/vercel.json`: solo `regions: ["iad1"]`. Duración: Hobby + Fluid compute ya da 300 s por defecto (= máximo del plan); las peticiones deben quedar < 60 s (ver `backend/AGENTS.md` §13). No se usa `functions` para evitar un glob que no calce con el entrypoint zero-config y rompa el build.
- Protección de deploys: *Standard* (los previews y URLs de deploy piden login de Vercel; el dominio de producción `empatia-api.vercel.app` es público). El keep-alive y el jurado usan **solo** el dominio de producción.

## Variables de entorno

### Backend (`empatia-api`) — production y preview

| Variable | Notas |
|---|---|
| `DATABASE_URL` | **Obligatoria** (sin ella la app no arranca). Transaction pooler de Supabase, puerto **6543** |
| `SUPABASE_URL` | `https://<REF>.supabase.co` |
| `SUPABASE_PUBLISHABLE_KEY` | `sb_publishable_...` |
| `SUPABASE_SECRET_KEY` | `sb_secret_...` — solo backend |
| `ALLOWED_ORIGINS` | Lista separada por comas. Debe incluir la URL de producción del front cuando exista (`https://empatia-web.vercel.app`) |
| `HMAC_SECRET` | `openssl rand -hex 32` |
| `ENCRYPTION_KEY` | `openssl rand -hex 32` |

**Nunca** cargar `DATABASE_URL_DIRECT` en Vercel (solo Alembic/scripts locales).

Carga (la ejecuta el humano, lee `backend/.env` sin mostrar valores; idempotente gracias a `--force`):

```bash
cd /home/yeiver/Documentos/CastorData/empatIA/backend && source ~/.nvm/nvm.sh >/dev/null 2>&1; while IFS= read -r line || [ -n "$line" ]; do line="${line%$'\r'}"; case "$line" in ''|\#*) continue;; esac; k="${line%%=*}"; v="${line#*=}"; case "$k" in DATABASE_URL|SUPABASE_URL|SUPABASE_PUBLISHABLE_KEY|SUPABASE_SECRET_KEY|ALLOWED_ORIGINS|HMAC_SECRET|ENCRYPTION_KEY) ;; *) continue;; esac; v="${v%\"}"; v="${v#\"}"; [ -z "$v" ] && { echo "VACIA (no cargada): $k"; continue; }; for e in production preview; do printf '%s' "$v" | vercel env add "$k" "$e" --sensitive --yes --force >/dev/null 2>&1 && echo "ok   $k $e" || echo "FALLO $k $e"; done; done < .env; vercel env ls
```

Verificar con `vercel env ls` (desde `empatIA/backend/`): deben aparecer las 7 variables en Production y en Preview. Los cambios de variables **solo aplican a deploys nuevos**: tras cargarlas, hace falta un push (o un *Redeploy* del último deploy en el dashboard).

### Frontend (`empatia-web`) — pendiente

`NEXT_PUBLIC_API_URL` y `API_URL` (= https://empatia-api.vercel.app), `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` (o publishable), `LLM_MODEL` y la API key del proveedor del LLM (nunca con prefijo `NEXT_PUBLIC_`). Cruzar con `frontend/.env.example` al crear el proyecto.

## Rollback

1. `cd empatIA/backend && vercel ls empatia-api` → identificar el último deploy sano (*Ready*).
2. `vercel rollback <url-del-deploy-sano>` → el dominio de producción vuelve a apuntar a ese deploy.
3. Ojo: tras un rollback, Vercel desactiva la asignación automática del dominio a nuevos pushes hasta hacer `vercel promote` (o *Promote* en el dashboard) de un deploy nuevo y sano.
4. Diagnóstico después: `vercel inspect <url> --logs` (build) y `vercel logs <url>` (runtime).

## Estado actual (último checklist: 2026-12-12 16:18 COT)

Backend sano. Deploy de producción `dpl_21MFnZxTS1GVYqMDPYs7dGaYbPWE` (https://empatia-nvoisicli-yeiver-s-projects-0e0b428d.vercel.app), commit `9c29114`, función `fastapi` 26.56 MB en `iad1`.

| Check | Resultado |
|---|---|
| Build | Ready |
| `GET /health` | 200 `{"status":"ok","db":true}` (~1.1 s en frío) |
| `GET /docs`, `GET /openapi.json` | 200 / 200 |
| CORS preflight `Origin: http://localhost:3000` | 200, refleja el origen |
| CORS preflight `Origin: https://evil.example` | 400, sin `access-control-allow-origin` |

Keep-alive: `.github/workflows/keep-alive.yml` (cron diario 11:17 UTC + `workflow_dispatch`, curl con reintentos a `/health`, falla si falta `"db":true`). Commit `6fca1d0`, **pendiente de push**. Tras el push: lanzarlo una vez a mano (Actions → keep-alive → Run workflow). Ojo: GitHub desactiva los cron tras 60 días sin actividad en el repo.

## Pendientes

- [ ] Push de `6fca1d0` (keep-alive) y una ejecución manual para verificarlo.
- [ ] Crear `empatia-web` (root `frontend`) cuando exista la app Next.js; añadir su URL a `ALLOWED_ORIGINS` y redeploy del backend.

## Entrega (congelamiento)

_Pendiente: URL inmutable del deploy entregado + commit._
