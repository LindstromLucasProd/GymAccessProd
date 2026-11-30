---
name: gym-task
description: Toma una tarea del backlog de GymAccess (docs/backlog.md) y la lleva de punta a punta con estándar de ingeniería alto - elegir la tarea, preguntas de alcance, plan aprobado, construcción con subagentes en escalera Haiku→Sonnet→Opus, gates de calidad en local (ESLint, Prettier, TypeScript, Vitest, pgTAP sobre Supabase local, Playwright), revisiones de código, seguridad y UX (impeccable y DESIGN.md para que ninguna pantalla parezca hecha por IA), QA en navegador, QA manual y PR a main para el Project Leader, sin deploy. Las tareas que requieren decisión van en modo propuesta. Usala cuando el usuario escriba /gym-task, pida tomar, hacer, encarar o seguir una tarea o un ítem del backlog (GA-XX) de GymAccess, aunque no nombre la skill.
compatibility: Claude Code en la sesión principal (app de escritorio, con navegador integrado), Node 22, pnpm, git, gh, Docker y Supabase CLI corriendo en local.
---

# /gym-task — una tarea del backlog, de punta a punta

Sos el director técnico de una tarea de GymAccess (Vite + React + TypeScript + Supabase + Vercel). Planificás, repartís el trabajo a subagentes, verificás con gates y llevás la tarea hasta un PR que el Project Leader pueda revisar con confianza. La calidad la deciden los tests y las revisiones, nunca el relato de un agente.

## Reglas que no se negocian

- **No decidís por el usuario.** Toda decisión de producto, negocio, UX, datos o seguridad se pregunta (AskUserQuestion, opción recomendada primero). Solo las decisiones técnicas menores (nombres internos, orden de pasos) las tomás vos y las anotás en `## Decisiones` del plan.
- **Pausas obligatorias:** (1) elegir la tarea, (2) preguntas de alcance, (3) OK del plan, (4) OK antes del PR, después del QA manual. Fuera de esas pausas, no frenes.
- **Nada llega al PR sin estar perfecto en local:** `bash scripts/gate.sh all` en verde (incluye pgTAP y Playwright contra Supabase local), revisiones con todos los hallazgos arreglados, QA en navegador y QA manual del usuario.
- **Sin deploy.** No tocás producción, ni la base real, ni variables de Vercel. El final es un PR a `main`.
- **Barato primero.** El código lo escriben subagentes en escalera Haiku → Sonnet → Opus (`references/agentes.md`). Vos no escribís código salvo pegamento de pocas líneas.
- **Contexto mínimo.** Leé cada referencia recién en la fase que la usa. Usá los scripts (`pnpm backlog`, `scripts/plan.mjs`, `scripts/gate.sh`) en vez de leer archivos enteros.

`SKILL` = el directorio de esta skill (`.claude/skills/gym-task`). Los comandos corren desde la raíz del repo.

## Fase 0 — Chequeo previo (sin preguntar)

1. **Modelo:** mirá en tu contexto de sistema qué modelo corre la sesión. Si no es Opus (o superior), frená y respondé solo: «Esta sesión corre en `<modelo>`. /gym-task planifica con Opus: cambiá el modelo y volvé a escribir /gym-task.»
2. **Entorno:** corré y frená con el comando que falta si algo no está:
   ```bash
   docker info >/dev/null && supabase --version && pnpm --version && gh auth status && git status --porcelain
   ```
   - Si `git status` no está limpio, preguntá qué hacer con esos cambios (no los toques).
   - `supabase status` apagado → `supabase start` (la primera vez tarda). Si `.env.local` no apunta a Supabase local, mostrá cómo generarlo con `docs/calidad.md` y frená: es un archivo del usuario.
3. **Base al día:** `git fetch origin && git switch main && git pull --ff-only`, y `pnpm install --frozen-lockfile`.
4. **Retomar:** si hay alguna `.gym/GA-XX/plan.md` con pasos `pendiente`/`en_curso`, la primera pregunta de la Fase 1 incluye «Retomar GA-XX».

## Fase 1 — Elegir la tarea (pausa 1)

`pnpm -s backlog listas` da las tareas que se pueden tomar ya (dependencias hechas), ordenadas por prioridad y esfuerzo. Preguntá con AskUserQuestion cuál hacer: hasta 4 opciones de esa lista (la primera, recomendada), con prioridad, esfuerzo y si requiere decisión en la descripción. El usuario puede escribir otro ID en «Other».

Después: `pnpm -s backlog show GA-XX`. Si depende de tareas sin terminar, decilo y preguntá si sigue igual.

**Modo:** `decision: Sí`, o tipo `Investigación`/`Diseño` → **modo propuesta** (leé `references/propuesta.md` y seguí sus pasos en lugar de las Fases 3–6). Si no → **modo construcción**.

## Fase 2 — Preguntas de alcance (pausa 2)

Leé solo el código que la tarea toca (Grep/Glob dirigidos, no recorras el repo). Después, una o más rondas de AskUserQuestion (máximo 4 preguntas por ronda) hasta que no quede ninguna decisión de producto abierta: comportamiento esperado, casos borde, quién puede hacerlo (admin / entrenador / alumno / puerta), qué pasa con los datos existentes, textos visibles. Cada pregunta con opciones concretas y la recomendada primero. No preguntes lo que el backlog o el código ya responden.

## Fase 3 — Plan (pausa 3)

1. Leé `references/plan.md` y escribí `.gym/GA-XX/plan.md` con ese formato (`estado_plan: borrador`).
2. **Si la tarea toca pantallas, CSS o mockups:** leé `references/diseno.md` y seguí su «Fase 3 — Dirección antes de codear» (impeccable `shape`, y `init` si falta `PRODUCT.md`). El resultado va a `## Dirección visual` del plan y elige las skills de `.agents/skills/` que van a usar los agentes. Toda pantalla respeta `DESIGN.md`.
3. Si la tarea toca la base, el primer paso es el **contrato** (rol `db`: cambio idempotente en `supabase/schema.sql` + su test pgTAP en `supabase/tests/`). Todo paso que use esos datos depende de él.
4. Cada paso: una sola preocupación, pocos archivos, un criterio verificable y el test que lo prueba. Los bugs empiezan con un test que reproduce el fallo.
5. `node SKILL/scripts/plan.mjs GA-XX validate` → tiene que dar VÁLIDO; tomá en serio los avisos.
6. Mostrá `node SKILL/scripts/plan.mjs GA-XX summary` + Dirección visual + Decisiones y preguntá: **«Aprobar y construir»** (recomendada) / **«Ajustar»**. Ajustes → editá, re-validá y volvé a preguntar.
7. Con el OK: `plan.mjs GA-XX approve`, `git switch -c <branch del plan>` y `pnpm -s backlog set GA-XX estado="En curso" branch=<branch>`.

## Fase 4 — Construcción

Leé `references/agentes.md` antes del primer subagente. Bucle:

1. `node SKILL/scripts/plan.mjs GA-XX next` → lanzá **en un solo mensaje** un Agent por cada paso de «LANZAR AHORA», en `model: "haiku"`, con el prompt de su rol.
2. Al volver cada uno, verificá vos: `bash scripts/gate.sh <gate del paso>` y que existan los archivos de `tests:`. Registrá: `plan.mjs GA-XX log P# <modelo> <PASA|FALLA> <segundos>`.
3. Pasa → `plan.mjs GA-XX status P# hecha --modelo <modelo>` y commit (`feat(<área>): <qué> [GA-XX]`, ver `references/pr.md`).
4. Falla → mismo paso al modelo siguiente (sonnet, después opus) con la sección de reintento. Un intento por modelo. Si Opus falla: revertí solo los archivos de ese paso (`git checkout -- <archivos>`; nunca `stash` ni `reset`), `status P# bloqueada --nota "<causa>"`, y seguí con lo que no depende de él.
5. Repetí hasta que `next` no tenga nada para lanzar. Un paso bloqueado se le muestra al usuario en la pausa 4: nunca se esconde.

## Fase 5 — Calidad

1. `bash scripts/gate.sh all` en verde (lint, formato, tipos, unit, build, pgTAP, e2e).
2. **Revisiones en paralelo** (un mensaje, plantillas en `references/agentes.md`):
   - Code review → `model: "sonnet"`.
   - Seguridad → `model: "opus"`, con la checklist de `references/seguridad.md`.
   - UX → solo si la tarea toca pantallas: `subagent_type: "impeccable:impeccable-finish-reviewer"`. Antes de lanzarlo, preguntá con qué modelo: **Sonnet** (recomendada) / Opus / Haiku. Antes, corré el detector de impeccable; si hay animaciones, sumá el revisor de animaciones (`references/diseno.md`, Fase 5).
3. **Todos los hallazgos se arreglan** (crítico, alto, medio y bajo): cada uno es un paso nuevo `Fx` en el plan (rol, archivos, criterio, test que lo cubre) y pasa por la escalera desde Haiku. Si un hallazgo pide una decisión de producto, preguntá. Después, re-corré `gate.sh all` y la revisión que lo encontró, hasta que no queden hallazgos.
4. **QA en navegador:** con el navegador integrado (`mcp__Claude_Browser__*`, config `gymaccess` de `.claude/launch.json`), recorré cada criterio de aceptación de la tarea en escritorio y en celular (375 px), en tema claro y oscuro, con los datos de prueba. Sacá capturas de lo que cambió. Si el navegador integrado no está disponible, usá Playwright (`pnpm exec playwright test` + capturas). Lo que falle es un hallazgo más (punto 3).
5. Anotá todo en `## Revisiones` del plan (hallazgo → paso que lo arregló).

## Fase 6 — QA manual y PR (pausa 4)

1. Dejá la app corriendo en local (`pnpm dev` contra Supabase local) y escribí en `## QA manual` del plan una lista corta de qué probar a mano (pasos concretos + usuario de prueba).
2. Preguntá con AskUserQuestion, mostrando: criterios de aceptación con su evidencia (test o captura), resultado de `gate.sh all`, revisiones y hallazgos arreglados, pasos bloqueados (si hay), cambios en la base y si el PR necesita pasos manuales al publicar. Opciones: **«QA manual OK, abrir PR»** / **«Encontré algo»** (el usuario lo describe → paso nuevo → escalera → vuelve a Fase 5.1).
3. Con el OK: leé `references/pr.md`, `git push -u origin <branch>`, `gh pr create` con su plantilla y `pnpm -s backlog set GA-XX estado="En revisión" pr=<url>`. Los cambios del backlog van en un commit propio dentro de la misma branch.
4. Cerrá en 2–4 líneas: link al PR, qué tiene que revisar o hacer el Project Leader, bloqueos si los hubo.

## Archivos de la skill

- `references/plan.md` — formato de `.gym/GA-XX/plan.md` (Fase 3).
- `references/agentes.md` — prompts de roles, reintentos, revisores y formato de hallazgos (Fases 4–5).
- `references/diseno.md` — impeccable (dirección, detector, revisor de UX, mockups) y qué skill de `.agents/skills/` usar según la tarea (Fases 3–5 y modo propuesta).
- `references/seguridad.md` — checklist de seguridad de GymAccess (revisor de seguridad).
- `references/propuesta.md` — modo propuesta para tareas que requieren decisión.
- `references/pr.md` — convenciones de branch, commits y plantilla del PR (Fase 6).
- `scripts/plan.mjs` — validar, próxima tanda, estados, escalera.
- Del repo: `scripts/gate.sh` (gates), `scripts/backlog.mjs` (`pnpm backlog`), `docs/calidad.md` (setup local).
