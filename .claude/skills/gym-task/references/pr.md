# Branches, commits y PR

## Branch
`<tipo>/GA-XX-<slug-corto>` desde `main` actualizado. Tipos: `feat` (Feature/Mejora), `fix` (Bug), `chore` / `refactor` / `test` (Deuda), `docs` (propuestas).

## Commits (Conventional Commits, en español)
`<tipo>(<área>): <qué cambia, en presente> [GA-XX]` — por ejemplo `fix(ingresos): mostrar la hora en la zona del gimnasio [GA-01]`.
- Un commit por paso que pasa su gate (después de `plan.mjs status ... hecha`), más uno por los cambios del backlog (`chore(backlog): GA-XX en revisión`).
- Cada mensaje termina con la línea de co-autoría que indique la sesión.
- Nunca `--no-verify`, `--amend` sobre commits ya pusheados ni `push --force` a `main`.

## Plantilla del PR

`gh pr create --base main --title "<tipo>(<área>): <título> [GA-XX]" --body-file <archivo>`:

```markdown
## GA-XX — <título del backlog>

<2–3 líneas: qué problema resuelve y para quién>

## Qué cambió
- <3–6 bullets con lo visible para el usuario y lo técnico relevante>

## Cambios en la base
<"Sin cambios." o lista: función/tabla → qué hace. Recordá que schema.sql se corre a mano en producción.>

## Cómo probarlo
1. `supabase start` y `pnpm dev`
2. <pasos concretos del QA manual, con el usuario de prueba>

## Calidad
- `bash scripts/gate.sh all`: ✅ (lint, formato, tipos, unit, build, pgTAP, e2e)
- Revisiones: código (sonnet), seguridad (opus), UX (<modelo> | no aplica) — <n> hallazgos, todos arreglados
- QA en navegador: <capturas o descripción> · QA manual: aprobado por <usuario>
- Escalera: <salida de `plan.mjs GA-XX ladder`>

## Decisiones
- <de las secciones Respuestas y Decisiones del plan>

## Para publicar
<pasos manuales (SQL, variables de entorno, configuración) o "Nada: solo mergear y deployar">

<línea de atribución que indique la sesión>
```

Después de crear el PR, si el entorno tiene las herramientas de PR de la app, vinculalo a la sesión y mirá el CI; no lo sondees en bucle.
