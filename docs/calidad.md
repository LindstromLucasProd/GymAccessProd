# Calidad: tests, gates y CI

Todo cambio entra por PR y pasa el mismo gate en local y en GitHub Actions (`.github/workflows/ci.yml`).

## Requisitos (una vez)

- Node 22 y pnpm (`corepack enable`; la versión sale de `packageManager` en `package.json`).
- Docker corriendo y la [CLI de Supabase](https://supabase.com/docs/guides/local-development).
- `pnpm install` y `pnpm exec playwright install chromium`.

## Supabase local

```bash
supabase start                     # base local con supabase/schema.sql + supabase/datos-prueba.sql (seed)
supabase status -o env | tr -d '"' | sed -n 's/^API_URL=/VITE_SUPABASE_URL=/p; s/^ANON_KEY=/VITE_SUPABASE_ANON_KEY=/p' > .env.local
supabase db reset                  # vuelve la base local a cero (schema + datos de prueba)
supabase stop                      # apaga los contenedores
```

`.env.local` apunta la app a la base local. Nunca pongas ahí claves de producción mientras corrés los tests.

## Gate

```bash
bash scripts/gate.sh               # rápido: lint + formato + tipos + unit
bash scripts/gate.sh all           # todo: rápido + build + pgTAP + e2e (necesita Supabase local)
bash scripts/gate.sh db e2e        # alcances sueltos: lint · format · types · unit · build · db · e2e
```

| Alcance  | Qué corre                                                  | Dónde viven los tests                  |
| -------- | ---------------------------------------------------------- | -------------------------------------- |
| `lint`   | ESLint (`eslint.config.js`)                                | —                                      |
| `format` | Prettier sobre los archivos cambiados contra `origin/main` | —                                      |
| `types`  | `tsc -b`                                                   | —                                      |
| `unit`   | Vitest (zona horaria del gimnasio fija)                    | `src/**/*.test.ts`, `api/**/*.test.ts` |
| `build`  | `vite build`                                               | —                                      |
| `db`     | `supabase db reset` + pgTAP                                | `supabase/tests/*.test.sql`            |
| `e2e`    | Playwright contra `vite preview`, escritorio y celular     | `tests/e2e/*.spec.ts`                  |

Prettier revisa solo los archivos que tocás (el código viejo se formatea de una vez en GA-21).

## Backlog y tareas

- Backlog: `docs/backlog.md` (fuente) → `pnpm backlog excel` regenera `docs/backlog.xlsx`.
- `pnpm backlog listas` muestra lo que se puede tomar ya.
- Para hacer una tarea de punta a punta con Claude Code: `/gym-task` (`.claude/skills/gym-task`).
