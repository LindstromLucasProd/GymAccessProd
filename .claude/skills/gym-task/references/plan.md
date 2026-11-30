# Formato de `.gym/GA-XX/plan.md`

Lo leen `scripts/plan.mjs` y subagentes que no tienen tu contexto: respetá los nombres de secciones y campos. `.gym/` no se commitea; lo que importa del plan viaja en la descripción del PR.

````markdown
---
tarea: GA-03
titulo: Pagos: "Total" ordena por fecha y suma filtros con buscador
modo: construccion
branch: feat/GA-03-pagos-filtros
estado_plan: borrador
creado: 2026-11-18
---

## Objetivo
2–4 líneas: qué existe al terminar y para quién.

## Respuestas
- <pregunta de la Fase 2> → <respuesta del usuario>

## Fuera de alcance
- Lo que no se hace a propósito (evita que un subagente "agregue de paso").

## Cambios en la base
Tablas, columnas, funciones y permisos que cambian, o `Sin cambios.`

## Dirección visual
Solo si toca pantallas (ver diseno.md): modo de la superficie, jerarquía, componentes de DESIGN.md que usa, estados,
celular, excepciones aprobadas y skills de .agents/skills por paso. Si no toca pantallas: `No aplica.`

## Pasos

### P1 — Contrato: filtros de pagos en la base
- rol: db
- depende: —
- archivos: supabase/schema.sql, supabase/tests/pagos_filtros.test.sql
- criterio: pagos_buscar(texto, medio, desde, hasta) devuelve solo pagos del rango, más recientes primero; anon no puede ejecutarla
- tests: supabase/tests/pagos_filtros.test.sql
- gate: db
- estado: pendiente

### P2 — Lista de pagos con orden y filtros
- rol: front
- depende: P1
- archivos: src/pages/admin/Cobros.tsx, src/lib/pagos.ts, src/lib/pagos.test.ts
- criterio: con "Total" activo el primer pago es el más reciente; buscar por nombre o DNI filtra; los filtros se combinan y se limpian
- tests: src/lib/pagos.test.ts, tests/e2e/pagos.spec.ts
- gate: rapido e2e
- estado: pendiente

## Decisiones
- <decisión técnica menor> — <por qué>

## Revisiones
_(Fase 5: hallazgo → paso Fx que lo arregló)_

## QA manual
_(Fase 6: pasos para probar a mano)_
````

## Campos de cada paso

| Campo | Valores | Para qué |
|---|---|---|
| `rol` | `db` · `back` · `front` · `tests` · `docs` | Elige la plantilla de `agentes.md` |
| `depende` | IDs separados por espacio, o `—` | `next` no lo lanza hasta que estén `hecha` |
| `archivos` | rutas separadas por coma | Alcance del subagente. Pasos con archivos en común no corren en paralelo |
| `criterio` | resultado observable | Lo que el test tiene que probar. "Funciona" no es un criterio |
| `tests` | rutas de tests | Tienen que existir y pasar |
| `gate` | alcances de `scripts/gate.sh`, separados por espacio | El gate más angosto que corre esos tests |
| `estado` | `pendiente` · `en_curso` · `hecha` · `bloqueada` | Lo cambia `plan.mjs status`, nunca un subagente |
| `modelo`, `nota` | opcionales | Los escribe `plan.mjs status` |

## Reglas de descomposición

- Si toca la base, **P1 es el contrato** (`rol: db`, gate `db`): cambio idempotente en `supabase/schema.sql` (se puede correr dos veces sin perder datos) + test pgTAP.
- Un paso = una preocupación y hasta ~6 archivos, para que Haiku lo resuelva solo con su prompt.
- Un bug arranca con un test que lo reproduce y falla; el arreglo lo pone en verde.
- Toda pantalla nueva o cambiada tiene un test e2e del flujo principal (`tests/e2e/*.spec.ts`).
- Los fixes de las revisiones se agregan como `### F1 — ...` con los mismos campos.
- IDs correlativos que nunca se reutilizan.
