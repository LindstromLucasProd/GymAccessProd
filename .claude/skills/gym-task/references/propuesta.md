# Modo propuesta

Para tareas con `decision: Sí` o de tipo `Investigación` / `Diseño` (mockups, propuestas, reuniones). El resultado no es código de producción: es un documento para debatir y decidir, y las tareas que salen de esa decisión.

## Pasos

1. **Preguntas de alcance (pausa 2):** qué hay que decidir, quién decide (usuario, Project Leader, contador, reunión), restricciones conocidas (costos, legales, tiempos) y qué formato sirve para debatir.
2. **Investigación:** código actual que se ve afectado (Grep dirigido) y, si hace falta, documentación oficial (APIs de terceros, normativa). Citá las fuentes con link. Lo legal o fiscal (ARCA, facturación, datos personales) se marca como «a validar con un profesional».
3. **Documento** `docs/propuestas/GA-XX-<slug>.md`:
   - Problema y objetivo (3–5 líneas).
   - 2–3 opciones, cada una con cómo funciona, impacto en datos y seguridad, esfuerzo (S/M/L/XL), costos, riesgos y pros y contras.
   - Recomendación y por qué.
   - Preguntas abiertas para la reunión.
   - Tareas que saldrían de la opción recomendada (título, prioridad, esfuerzo, dependencias, criterio de aceptación).
4. **Mockups** (obligatorios si la tarea es de UI): 2–3 variantes hechas **con impeccable**, como páginas HTML estáticas en `docs/propuestas/GA-XX/`, con capturas en escritorio y celular y en tema claro y oscuro. Siguen `DESIGN.md` salvo que la tarea sea un rediseño aprobado por el usuario. Cómo hacerlo: `references/diseno.md`, «Modo propuesta».
5. **OK antes del PR (pausa 4):** mostrá el resumen de la propuesta y las tareas que propone. Opciones: «Abrir PR de la propuesta» / «Ajustar».
6. **PR:** branch `docs/GA-XX-<slug>`, PR con la propuesta, y `pnpm -s backlog set GA-XX estado="En definición" branch=... pr=...`. Las tareas propuestas **no** se cargan al backlog hasta que la decisión esté tomada: cuando el usuario confirme la opción elegida (en esta sesión o en otra), cargalas con `pnpm backlog add ...` (`depende` = GA-XX si corresponde) y pasá GA-XX a `Hecha`.

Las revisiones de código y seguridad no aplican, salvo que la propuesta toque datos personales, pagos o permisos: ahí corré el revisor de seguridad (opus) sobre el documento.
