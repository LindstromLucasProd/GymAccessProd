# Diseño: impeccable y skills de diseño

Objetivo: que ninguna pantalla parezca hecha por IA. La autoridad visual es **`DESIGN.md`** (raíz del repo; su sidecar `.impeccable/design.json`): North Star «El Tablero de Pista», negro + Amarillo Marcador solo donde informa, sin bordes, cifras en Barlow Condensed. Leé esta referencia en toda tarea que toque pantallas, CSS o mockups.

## Ubicar impeccable

Es la skill de plugin `impeccable:impeccable`. Su directorio base (`IMP`) aparece al cargarla («Base directory for this skill: …»). De ahí salen:
- `IMP/scripts/impeccable` — launcher (`context`, `detect`). En Windows sin `sh`: `IMP/scripts/impeccable.cmd`.
- `IMP/reference/craft-floor.md` — piso de calidad y prohibiciones; los agentes de frontend lo leen antes de editar UI.

Si impeccable no está instalada, frená y pedile al usuario que la instale: es obligatoria en tareas con pantallas.

## Fase 3 — Dirección antes de codear (sesión principal)

Solo si la tarea crea o cambia pantallas.
1. Si no existe `PRODUCT.md` en la raíz: cargá impeccable con `init` y completalo con el usuario (es una vez por proyecto; va commiteado en la branch de la tarea).
2. Cargá impeccable con `shape <qué pantalla y para qué>`. Sus preguntas son parte de la pausa 2: hacelas con AskUserQuestion. Una tarea que es un refinamiento chico de una pantalla existente puede saltar `shape` (impeccable lo permite sobre el sistema actual), pero preguntá antes de saltarlo.
3. Pasá lo decidido a la sección `## Dirección visual` del plan: modo de la superficie (casi siempre Operate), jerarquía de la pantalla, qué componentes de DESIGN.md usa, estados, comportamiento en celular, y cualquier excepción a DESIGN.md aprobada por el usuario. Esa sección es el contrato que reciben los agentes de frontend y el revisor de UX.

## Fase 4 — Agentes de frontend

El prompt del rol `front` suma (ver `agentes.md`):
- Leer `DESIGN.md` y `IMP/reference/craft-floor.md` (ruta absoluta) antes de editar.
- La `## Dirección visual` del plan, pegada en el prompt.
- Las skills de `.agents/skills/` que correspondan según la tabla de abajo (ruta a su `SKILL.md`; el agente la lee y la sigue).

## Fase 5 — Detector y revisor de UX

1. Detector mecánico, una vez, sobre los archivos de UI cambiados:
   ```bash
   "IMP/scripts/impeccable" detect --json $(git diff --name-only origin/main...HEAD -- 'src/**/*.tsx' 'src/**/*.css')
   ```
   Cada hallazgo es un paso `Fx` (se arreglan todos).
2. Revisor de UX = `Agent(subagent_type: "impeccable:impeccable-finish-reviewer", model: <el que elija el usuario, Sonnet por defecto>)`. Prompt: branch y diff contra `origin/main`, `DESIGN.md` como mundo visual, `## Dirección visual` del plan como contrato, capturas del QA en navegador si ya existen (rutas), y la checklist de UX de `agentes.md` (estados, celular, tema claro y oscuro, WCAG 2.1 AA). Que responda en el formato de hallazgos de `agentes.md`.
3. Si la tarea tiene animaciones, sumá un revisor con `.agents/skills/review-animations/SKILL.md` (mismo modelo que el de UX).

## Modo propuesta — mockups (obligatorio en tareas de UI)

Las variantes se hacen con impeccable (`shape` y, para alternativas, `generate` o `live` si el entorno lo permite), sobre DESIGN.md salvo que la tarea sea un rediseño que lo reemplace (eso lo decide el usuario y sigue el flujo de rediseño de impeccable). Si las variantes son de un componente, `.agents/skills/prototype/SKILL.md` sirve para armarlas lado a lado.

## Skills de `.agents/skills/` según la tarea

La skill elige cuáles cargar. Se pasan como ruta a los subagentes; en la sesión principal se leen solo si hace falta decidir algo con ellas.

| Si la tarea… | Skill | Quién la usa |
|---|---|---|
| Tiene pantallas (siempre) | `design-taste-frontend`, `emil-design-eng` | agente `front` |
| Muestra listas, nombres, montos o datos variables | `break-ui` | agente `tests` (casos e2e con datos extremos) |
| Agrega o cambia animaciones | `animate`, `choreograph` (varios elementos), `animation-performance` | agente `front` |
| Tiene animaciones en el diff | `review-animations` | revisor (Fase 5) |
| Quiere saber dónde animar o dónde sobra | `find-animation-opportunities`, `remove-animations`, `improve-animations` | sesión principal, en la Fase 3 |
| Describe una animación con palabras vagas | `animation-vocabulary` | sesión principal, para escribir el criterio |
| Tiene arrastrar, deslizar, hojas o swipes (p. ej. calendario GA-11) | `gestures`, `apple-design` | agente `front` |
| Es de la app del alumno en el celular (PWA) | `mobile-native` | agente `front` |
| Agrega avisos tipo toast | `ask-sonner` | agente `front` (solo si se aprobó sumar la librería) |
| Necesita una librería nueva (DnD, gráficos, inputs) | `pick-ui-library` | sesión principal: propone y **pregunta** antes de sumarla |
| Pide variantes visuales para elegir | `prototype` | modo propuesta |
| Es React Native/Expo o Swift | `animate-expo`, `write-swift` | no aplica a GymAccess hoy |

Si dos fuentes chocan, manda: decisión del usuario > `## Dirección visual` del plan > `DESIGN.md` > impeccable > skills de `.agents/skills/`.
