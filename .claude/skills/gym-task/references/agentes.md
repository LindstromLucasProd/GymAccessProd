# Subagentes

Cada subagente arranca sin tu contexto: el prompt tiene que alcanzarle solo. Pasale rutas y criterios, no pegues archivos enteros (el agente los lee). Respuesta corta = menos tokens para vos.

## Plantilla base (constructores)

```
Sos el agente <ROL> de GymAccess (Vite + React 18 + TypeScript + Supabase + Vercel). Repo: <ruta>. Branch: <branch>.
Tarea <GA-XX>, paso <P#>: <título>.

Objetivo / criterio de aceptación: <criterio>
Alcance: solo podés tocar <archivos>. Nada fuera de eso.
Tests que tienen que existir y pasar: <tests>
Validación: corré `bash scripts/gate.sh <gate>` y dejalo en verde antes de terminar.
Contexto que necesitás: <2–5 líneas: decisiones del plan, nombres de funciones/tablas, convenciones relevantes>

<instrucciones del rol>

Reglas: no edites .gym/ ni docs/backlog.md; no hagas commits; no cambies dependencias sin que el prompt lo diga; textos visibles en español rioplatense, claros y cortos.
Al terminar respondé SOLO: archivos tocados · qué hiciste (3–5 líneas) · resultado del gate.
```

### Reintento (se agrega al subir de modelo)

```
Intento anterior (<modelo>) falló. Log del gate (recortado):
<solo las líneas del error>
Lo que hizo: <git diff --stat + 2 líneas>
Partí del código actual; no empieces de cero.
```

## Instrucciones por rol

**db** — `supabase/schema.sql` y `supabase/tests/*.test.sql`.
- Cambios idempotentes: `create table if not exists`, `add column if not exists`, `create or replace function`, `drop policy if exists` antes de `create policy`.
- Toda tabla con RLS y políticas por operación. Funciones `security definer` con `set search_path = public` y chequeo de rol adentro (`es_personal()`, `es_admin()`).
- Permisos explícitos: `revoke execute ... from public` y `grant` solo al rol que corresponde. Nada para `anon` salvo que el criterio lo pida.
- Test pgTAP por cambio: el caso feliz, el rol que NO puede, y el caso borde del criterio. Plantilla: `supabase/tests/seguridad_base.test.sql`.

**back** — `api/*.ts` (funciones de Vercel) y `src/lib/*` sin UI.
- Validá todo input en el servidor (tipos, largos, formatos) y devolvé errores genéricos al cliente, sin detalles internos.
- Claves secretas solo desde `process.env` sin prefijo `VITE_`. Nunca en `src/`.
- Lógica pura en funciones exportadas con test Vitest al lado (`*.test.ts`).

**front** — `src/pages/**`, `src/components/**`, CSS.
- Antes de editar, leé `DESIGN.md` (sistema visual: tokens, componentes, reglas) y `<IMP>/reference/craft-floor.md` (piso de calidad de impeccable; la sesión principal pone la ruta absoluta). Seguí la `## Dirección visual` del plan, que va pegada en este prompt.
- Leé y seguí las skills de diseño que el plan asigna a este paso (`.agents/skills/<nombre>/SKILL.md`; ver `references/diseno.md`).
- Usá los tokens de `src/styles.css` (`var(--y)`, `var(--s1)`, …), nunca colores sueltos. Reutilizá los componentes que ya existen (mirá una pantalla vecina antes de crear algo). Sin librerías nuevas de UI salvo que el plan lo diga.
- Estados completos: cargando, vacío, error y éxito. Funciona en celular (375 px) y escritorio, tema claro y oscuro.
- Accesible: labels en inputs, roles y nombres en botones, foco visible, navegable con teclado.
- Fechas y horas en la zona del gimnasio (America/Argentina/Buenos_Aires) con los helpers de `src/lib/dates.ts`.
- Test e2e del flujo en `tests/e2e/` (Playwright, selectores por rol o label, no por clase).

**tests** — solo tests: unit (Vitest), pgTAP o e2e (Playwright). Si un test revela un bug, no lo arregles: dejalo fallando y reportalo en la respuesta.

**docs** — `docs/`, `SEGURIDAD.md`, `README`. Español claro, sin relleno.

## Revisores (Fase 5)

Revisan, no construyen: no editan archivos. Les pasás la branch, `git diff origin/main...HEAD --stat` y el criterio de la tarea; el diff lo leen ellos.

```
Sos el revisor de <CÓDIGO | SEGURIDAD | UX> de GymAccess. Repo: <ruta>. Branch: <branch> contra origin/main.
Tarea <GA-XX>: <título>. Criterio: <criterio>.
Revisá el diff (`git diff origin/main...HEAD`) y el código que toca. <foco del revisor>
No edites nada. Respondé SOLO con hallazgos en el formato de abajo, del más grave al menos grave, o "Sin hallazgos".
```

- **Código** (sonnet): bugs de lógica, casos borde, manejo de errores, condiciones de carrera, código muerto, duplicación, `any`, `console.log`, tests que no prueban el criterio, nombres confusos.
- **Seguridad** (opus): checklist completa de `references/seguridad.md` (pegala en el prompt).
- **UX** (`subagent_type: "impeccable:impeccable-finish-reviewer"`, modelo que elija el usuario): revisa contra `DESIGN.md` y la `## Dirección visual` del plan (detalles en `references/diseno.md`), más consistencia con el resto de la app, estados vacíos/error/carga, textos, celular y escritorio, contraste, foco, teclado, lectores de pantalla (WCAG 2.1 AA).

## Formato de hallazgos

```
[CRÍTICO|ALTO|MEDIO|BAJO] título corto
Dónde: archivo:línea
Qué pasa: 1–2 líneas
Evidencia: comando, test o snippet que lo muestra
Arreglo sugerido: 1–2 líneas
```

En GymAccess **se arreglan todos**, de cualquier severidad: cada uno es un paso `Fx` del plan.
