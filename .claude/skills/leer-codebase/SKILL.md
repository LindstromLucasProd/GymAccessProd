---
name: leer-codebase
description: Lee y resume partes del codebase de GymAccess con subagentes Haiku (baratos) para que el modelo principal no gaste tokens leyendo archivos enteros. Usala antes de un code review, una auditoría o una tarea grande cuando haya que entender muchos archivos, o cuando el usuario pida "leer el codebase con haiku", "mapear el código" o "resumir módulos", aunque no nombre la skill.
---

# Leer el codebase con Haiku

Objetivo: delegar la **lectura** a Haiku y dejar al modelo principal el **razonamiento** (lógica, bugs, seguridad).
Haiku resume y señala; el modelo principal verifica leyendo solo las líneas exactas que Haiku cita.

## Cómo

1. Partí el codebase en lotes de ~1.500–3.000 líneas por área (ej.: `supabase/schema.sql` por secciones,
   `api/`, `src/data/`, `src/lib/` por tema, `src/pages/admin/caja/`, `src/pages/student/`, etc.).
   Usá `wc -l` para medir. Ignorá `*.css` salvo que el foco sea UI.
2. Lanzá **un subagente por lote, todos en paralelo en un mismo mensaje**, con `Agent`:
   - `subagent_type: "Explore"` (solo lectura), `model: "haiku"`.
   - Prompt con la plantilla de abajo, rellenando archivos y foco.
3. Con los informes: armá la lista de "puntos sospechosos" y **verificá cada uno vos** leyendo
   `archivo:línea` con `Read` (offset/limit chicos). Nunca reportes un hallazgo de Haiku sin verificarlo:
   Haiku produce falsos positivos.

## Plantilla de prompt para cada subagente

```
Leé COMPLETOS estos archivos de GymAccess (React + Vite + Supabase, español rioplatense):
<lista de rutas absolutas>

Devolvé, en menos de 600 palabras:
1. Mapa: por archivo, 1–2 líneas de qué hace y las funciones/exports clave con su línea.
2. Contratos: qué datos entran/salen (tablas, RPCs de Supabase, props, endpoints) y supuestos implícitos.
3. Sospechosos: lista de `ruta:línea — qué te llama la atención` (lógica de fechas/zonas horarias,
   dinero/redondeo, permisos/RLS, nulls/arrays vacíos, carreras/async sin await, errores tragados,
   off-by-one, validaciones solo en el cliente, estado React desincronizado). Citá el código exacto (1 línea).
No opines de estilo ni CSS. No propongas arreglos largos. Si no hay nada sospechoso, decilo.
```

## Reglas

- Haiku lee; el modelo principal decide. Severidad y veredicto los pone el principal.
- No le pases a Haiku secretos ni `.env`.
- Si un lote vuelve vago ("parece bien"), re-lanzalo más chico o con foco concreto.
