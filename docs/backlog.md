# Backlog de GymAccess

Fuente de verdad del backlog. El Excel `docs/backlog.xlsx` se regenera desde acá: `pnpm backlog excel`.
No edites el Excel a mano: los cambios se pierden.

- Comandos: `pnpm backlog list | listas | show GA-XX | set GA-XX estado="En curso" | add ... | check | excel`.
- Para trabajar una tarea de punta a punta: `/gym-task` (skill en `.claude/skills/gym-task`).
- Valores válidos — tipo: Bug, Mejora, Feature, Investigación, Diseño, Deuda · prioridad: P0-P3 · esfuerzo: S, M, L, XL ·
  decision: No, Sí · estado: Pendiente, En definición, Lista para hacer, En curso, En revisión, Hecha, Descartada.
- Prioridad — P0 urgente o requisito para salir al mercado · P1 alto valor y poco esfuerzo · P2 importante, necesita definición o es grande · P3 exploratorio.
- Esfuerzo — S ≈ medio día · M ≈ 1-3 días · L ≈ 1 semana · XL > 1 semana (hay que partirla antes de hacerla).
- Solo quedan las tareas por hacer: cuando una tarea queda Hecha (PR mergeado), se borra de acá. El historial está en git y en los PR.

## GA-02 · Cobros: elegir el mes desde el botón de arriba a la derecha

- tipo: Mejora
- area: Cobros
- prioridad: P1
- esfuerzo: S
- decision: No
- depende:
- estado: Pendiente
- responsable:
- branch:
- pr:

**Alcance:** Hoy el selector solo avanza o retrocede con flechas. Al tocar el nombre del mes se abre un selector de mes/año.

**Aceptación:** Tocando el mes se abre un selector; al elegir "marzo 2026" la pantalla y el informe quedan en ese mes. Respeta el límite de 24 meses hacia atrás.

**Notas técnicas:** Cobros.tsx: componente month-pick (MESES_ATRAS = 24). Revisión 26/11/2026: Parcial: el selector de mes y año ya existe en Caja (src/pages/admin/caja/CajaLayout.tsx, SelectorPeriodo). Falta el tope de 24 meses hacia atrás. La pantalla Cobros vieja pasó a Caja → Cobros.

## GA-03 · Pagos: "Total" ordena por fecha y suma filtros con buscador

- tipo: Mejora
- area: Cobros
- prioridad: P1
- esfuerzo: M
- decision: No
- depende:
- estado: Pendiente
- responsable:
- branch:
- pr:

**Alcance:** El botón "Total" ordena todos los pagos del más reciente al más viejo. Se agregan filtros (medio de pago, plan, rango de fechas, quién cobró) y un buscador por nombre o DNI.

**Aceptación:** Con "Total" activo, el primer pago es el más reciente. Buscar "pérez" o un DNI filtra al instante; los filtros se combinan y se pueden limpiar.

**Notas técnicas:** Paginar o virtualizar si hay muchos pagos. Filtrar en la base (no traer todo) si pasa de ~1000 filas. Revisión 26/11/2026: Parcial: Caja → Cobros ya filtra por medio, concepto, estado y anulados, busca por nombre, DNI o teléfono y ordena del más reciente al más viejo. Faltan el botón «Total» y los filtros por fechas, por quién cobró y por plan.

## GA-05 · Configuración: aviso de vencimiento

- tipo: Feature
- area: Configuración
- prioridad: P1
- esfuerzo: M
- decision: Sí
- depende:
- estado: Pendiente
- responsable:
- branch:
- pr:

**Alcance:** Configurar cuántos días antes del vencimiento se avisa, a quién (alumno / recepción) y por dónde (app, pantalla de la puerta, WhatsApp/email a futuro).

**Aceptación:** El admin define "avisar 5 días antes"; el alumno lo ve en la app y en la puerta, y recepción tiene la lista de próximos vencimientos.

**Notas técnicas:** Decisión: canales. Guardar en una tabla de configuración del gimnasio. WhatsApp/email queda para otra tarea (costo y plantillas).

## GA-06 · Configuración: prender o apagar la distinción por género

- tipo: Feature
- area: Configuración
- prioridad: P2
- esfuerzo: S
- decision: No
- depende:
- estado: Pendiente
- responsable:
- branch:
- pr:

**Alcance:** Opción global para usar o no la distinción por género en rutinas y estadísticas.

**Aceptación:** Con la opción apagada no aparece nada de género en la app; prendida, aparecen los campos de GA-07.

**Notas técnicas:** Bandera en configuración del gimnasio; leerla una vez en el contexto de la app. Revisión 26/11/2026: Hoy el Plan semanal siempre ofrece el modo por género (src/lib/planSemanal.ts): la bandera tiene que apagarlo también ahí.

## GA-07 · Rutinas: distinción por género

- tipo: Mejora
- area: Rutinas
- prioridad: P2
- esfuerzo: M
- decision: No
- depende: GA-06
- estado: Pendiente
- responsable:
- branch:
- pr:

**Alcance:** Cambio chico en Rutinas: marcar una rutina como femenina / masculina / mixta y filtrar por eso.

**Aceptación:** Al crear una rutina se elige el género (si GA-06 está prendido) y la lista se puede filtrar.

**Notas técnicas:** Columna nueva con valor por defecto "mixta"; migración idempotente en schema.sql. Revisión 26/11/2026: Parcial: el Plan semanal ya arma sesiones por género (usa alumno_ajustes.sexo). Falta el género en la rutina misma y el filtro de la lista.

## GA-08 · Rutinas: más herramientas para el entrenador

- tipo: Feature
- area: Rutinas
- prioridad: P2
- esfuerzo: L
- decision: Sí
- depende:
- estado: Pendiente
- responsable:
- branch:
- pr:

**Alcance:** Dar más juego al entrenador: superseries/circuitos, RPE o RIR, progresión semanal, notas por ejercicio, duplicar y versionar rutinas, plantillas.

**Aceptación:** Se acuerda una lista cerrada de herramientas; cada una se puede usar en el editor y el alumno la ve bien en su app.

**Notas técnicas:** Decisión: alcance. Partir en sub-tareas después de la definición. Cuidar compatibilidad con rutinas ya guardadas. Revisión 26/11/2026: Parcial: ya hay superseries y circuitos, técnicas, notas, versiones y carpetas (86660fc). Falta definir la lista cerrada de herramientas.

## GA-09 · Enviar rutinas a todos y a personalizados (propuesta)

- tipo: Investigación
- area: Rutinas
- prioridad: P2
- esfuerzo: M
- decision: Sí
- depende: GA-10
- estado: Pendiente
- responsable:
- branch:
- pr:

**Alcance:** Pensar y proponer cómo asignar una rutina a todos los alumnos, a un grupo (plan, nivel, género) o a alumnos puntuales, y cómo se entera el alumno.

**Aceptación:** Documento corto con 2-3 opciones, mockup y la elegida; después se convierte en tareas.

**Notas técnicas:** Modelo posible: tabla de asignaciones (rutina, destino: todos/grupo/alumno, desde, hasta).

## GA-10 · Alumnos personalizados por entrenador (propuesta)

- tipo: Investigación
- area: Rutinas / Personal
- prioridad: P2
- esfuerzo: L
- decision: Sí
- depende:
- estado: Pendiente
- responsable:
- branch:
- pr:

**Alcance:** Que cada entrenador tenga "sus" alumnos personalizados: los ve primero, les arma rutinas y sigue su progreso.

**Aceptación:** Propuesta aprobada con permisos claros (qué ve un entrenador de alumnos que no son suyos).

**Notas técnicas:** Impacta RLS: revisar con el mismo criterio de la auditoría de seguridad.

## GA-11 · Sección Calendario con "Armar rutina semanal"

- tipo: Feature
- area: Calendario
- prioridad: P2
- esfuerzo: L
- decision: No
- depende: GA-09
- estado: Pendiente
- responsable:
- branch:
- pr:

**Alcance:** Nueva sección Calendario: el entrenador arrastra rutinas ya armadas a los días de la semana (drag and drop) para armar la semana de un alumno o grupo.

**Aceptación:** Se arma una semana arrastrando rutinas; se guarda y el alumno ve en su app la rutina del día.

**Notas técnicas:** Usar una librería de DnD accesible (teclado + táctil), p. ej. dnd-kit. Revisión 26/11/2026: Parcial: el Plan semanal ya tiene arrastre de rutinas a los días (PlanSemanal.tsx). Falta la sección Calendario y la asignación a alumnos o grupos.

## GA-13 · Mapa en vivo: qué alumnos están y en qué ejercicio

- tipo: Investigación
- area: Actividad
- prioridad: P3
- esfuerzo: XL
- decision: Sí
- depende: GA-08
- estado: Pendiente
- responsable:
- branch:
- pr:

**Alcance:** Algoritmo para saber en vivo quién está en el gimnasio y en qué ejercicio/máquina, y usar esos datos para generar rutinas (ocupación, evitar cuellos de botella).

**Aceptación:** Prototipo que con los datos actuales (ingresos + entrenamientos cargados) muestra ocupación por ejercicio y sugiere una rutina alternativa.

**Notas técnicas:** Arrancar con los datos que ya hay (ingresos y entrenamientos). Sensores/QR por máquina quedan para una segunda etapa.

## GA-14 · Stock y caja (sección aparte)

- tipo: Feature
- area: Caja / Stock
- prioridad: P2
- esfuerzo: XL
- decision: Sí
- depende:
- estado: En curso
- responsable:
- branch:
- pr:

**Alcance:** Sistema de stock (productos, entradas, salidas, alertas de mínimo) y control y cobro de caja (apertura, cierre, arqueo).

**Aceptación:** Se vende un producto, baja el stock, entra en la caja del día y el cierre de caja cuadra.

**Notas técnicas:** Decisión: alcance. Mismo cuidado que cobros: funciones en la base con controles de monto y auditoría. Revisión 26/11/2026: Caja y Productos mergeados en main (147fa77, 3c14d6c, 62957dc). Faltan los puntos sin marcar de «Antes de mergear» en docs/caja-productos-pendientes.md: correr supabase test db, probar en el navegador cobro, anulación, cierre y stock, y aplicar schema.sql en remoto. Hallazgos del code review en GA-76 y GA-80.

## GA-15 · Cobro con Mercado Pago (QR y posnet)

- tipo: Investigación
- area: Cobros
- prioridad: P2
- esfuerzo: XL
- decision: Sí
- depende:
- estado: Pendiente
- responsable:
- branch:
- pr:

**Alcance:** Revisar la API de Mercado Pago para generar QR de cobro y cobrar con posnet (Point); el pago confirmado se registra solo.

**Aceptación:** Un cobro de prueba en sandbox con QR y con Point queda registrado en Cobros sin cargarlo a mano.

**Notas técnicas:** Webhooks firmados en api/\*. Nunca guardar datos de tarjeta. Probar solo con credenciales de prueba.

## GA-16 · Factura electrónica con ARCA

- tipo: Investigación
- area: Cobros
- prioridad: P2
- esfuerzo: XL
- decision: Sí
- depende: GA-15
- estado: Pendiente
- responsable:
- branch:
- pr:

**Alcance:** Emitir factura electrónica (WSFE de ARCA) desde un cobro. Revisar bien los legales: tipo de factura según condición fiscal, punto de venta, certificado.

**Aceptación:** En homologación de ARCA se emite una factura C/B de prueba con CAE desde un cobro.

**Notas técnicas:** Decisión: contador. Certificado y clave privada solo del lado servidor. Validar requisitos con el contador antes de codear.

## GA-17 · Dashboard / landing / workflow de cobros + configuraciones

- tipo: Diseño
- area: Cobros
- prioridad: P2
- esfuerzo: L
- decision: Sí
- depende:
- estado: Pendiente
- responsable:
- branch:
- pr:

**Alcance:** Definir en REUNIÓN el flujo completo de cobros (landing, dashboard, configuraciones) antes de construir.

**Aceptación:** Minuta de la reunión con el flujo acordado y las tareas resultantes.

**Notas técnicas:** Decisión: reunión. Juntar con GA-15 y GA-16: comparten el flujo de cobro.

## GA-18 · MCP Server (evaluar y proponer)

- tipo: Investigación
- area: Plataforma
- prioridad: P3
- esfuerzo: M
- decision: Sí
- depende:
- estado: Pendiente
- responsable:
- branch:
- pr:

**Alcance:** Ver bien qué aportaría un MCP Server de GymAccess (p. ej. consultar alumnos, vencimientos y cobros desde Claude) y proponer alcance y seguridad.

**Aceptación:** Propuesta con casos de uso, herramientas expuestas y modelo de permisos.

**Notas técnicas:** Solo lectura al principio; misma autenticación del personal.

## GA-19 · Mergear la auditoría de seguridad y hacer los pasos manuales

- tipo: Deuda
- area: Seguridad
- prioridad: P0
- esfuerzo: S
- decision: No
- depende:
- estado: Pendiente
- responsable:
- branch:
- pr:

**Alcance:** Revisar y mergear el PR de seguridad y hacer los pasos de SEGURIDAD.md (registro público apagado, service role en Vercel, schema.sql, cuenta de puerta).

**Aceptación:** node scripts/verificar-seguridad.mjs dice "Todo OK" contra producción.

**Notas técnicas:** PR MAXISD007/GymAccess#1. El check de Vercel falla por permisos de la cuenta, no por código. Revisión 26/11/2026: El PR #1 está mergeado (643aa98). Falta confirmar los pasos manuales de SEGURIDAD.md en producción y que scripts/verificar-seguridad.mjs diga «Todo OK».

## GA-20 · Base de calidad: tests y CI

- tipo: Deuda
- area: Plataforma
- prioridad: P0
- esfuerzo: M
- decision: No
- depende:
- estado: En curso
- responsable:
- branch: main
- pr:

**Alcance:** CI/CD en GitHub Actions en cada PR y push a main: ESLint, Prettier (archivos tocados), TypeScript, Vitest, build, pgTAP sobre Supabase local (Docker) y Playwright e2e. Un solo lockfile (pnpm). Gate local idéntico: scripts/gate.sh.

**Aceptación:** El workflow CI corre en verde en main y en cada PR; bash scripts/gate.sh all pasa en local con Supabase y Docker.

**Notas técnicas:** Es la base que usa la skill de ingeniería para validar cada tarea. Revisión 26/11/2026: CI roto: todas las corridas de GitHub Actions terminan en startup_failure a los 0 s (main y ramas), ninguna en verde. El gate local (lint, types, 457 tests, build) pasa. Revisar el workflow y la configuración de Actions de la cuenta (permisos, minutos, runners).

## GA-21 · Formatear todo el código con Prettier

- tipo: Deuda
- area: Plataforma
- prioridad: P1
- esfuerzo: S
- decision: No
- depende: GA-19 GA-20
- estado: Pendiente
- responsable:
- branch:
- pr:

**Alcance:** Pasar Prettier a todo el repo en un solo commit (hoy 74 archivos sin formato) y cambiar el gate de formato de «archivos tocados» a «todo el repo».

**Aceptación:** prettier --check . pasa en todo el repo y el CI lo exige.

**Notas técnicas:** Hacerlo justo después de mergear el PR de seguridad para no generar conflictos con ramas abiertas. Revisión 26/11/2026: Hoy son 22 archivos sin formato (no 74): pnpm exec prettier --check .

## GA-22 · Pasar schema.sql a migraciones de Supabase

- tipo: Deuda
- area: Plataforma
- prioridad: P2
- esfuerzo: M
- decision: Sí
- depende: GA-19
- estado: Pendiente
- responsable:
- branch:
- pr:

**Alcance:** Hoy la base se arma con supabase/schema.sql (idempotente) corrido a mano. Proponer y, si se aprueba, pasar a supabase/migrations con supabase db diff / db push.

**Aceptación:** Propuesta aprobada; si se hace: supabase db reset arma la base solo con migraciones y producción se actualiza con supabase db push.

**Notas técnicas:** Decisión: cambia cómo se publica la base. Hoy el seed local usa schema.sql + datos-prueba.sql (supabase/config.toml).

## GA-23 · SaaS multi-gimnasio: panel del dueño e infraestructura de deploy

- tipo: Investigación
- area: Plataforma
- prioridad: P3
- esfuerzo: L
- decision: Sí
- depende:
- estado: Pendiente
- responsable:
- branch:
- pr:

**Alcance:** Definir cómo pasar de un deploy por gimnasio a un SaaS: usuario dueño con panel propio (colores, logo de su app), una PWA por gimnasio y cómo se hace el deploy a nivel infraestructura.

**Aceptación:** Propuesta aprobada con modelo de datos multi-gimnasio, estrategia de deploy y alcance del panel del dueño.

**Notas técnicas:** Surgió en GA-01 (PRODUCT.md). Hoy cada gimnasio tiene su propio deploy y base.

## GA-24 · Puerta: otros medios de acceso (facial, huella, QR, NFC, código de barras)

- tipo: Investigación
- area: Puerta
- prioridad: P3
- esfuerzo: M
- decision: Sí
- depende:
- estado: Pendiente
- responsable:
- branch:
- pr:

**Alcance:** Investigar cómo funcionan e integrar reconocimiento facial, huella dactilar, QR desde la app del alumno, tarjetas NFC y lectores de código de barras, para gimnasios que ya tengan alguno instalado.

**Aceptación:** Propuesta con opciones, costos, hardware compatible y cómo se integra cada una con la puerta actual.

**Notas técnicas:** Surgió en GA-01 (PRODUCT.md). Hoy la puerta valida por DNI.

## GA-25 · Precios: no perder lo editado al recargar y guía de % para trimestral y anual

- tipo: Mejora
- area: Configuración
- prioridad: P1
- esfuerzo: M
- decision: No
- depende:
- estado: Pendiente
- responsable:
- branch:
- pr:

**Alcance:** Bug (viene de main): el store recarga al volver el foco y cada 60 s, y Precios pisa el borrador con los precios de la base: al pasar de un plan a otro se pierde el cambio anterior. Arreglarlo para editar todos y guardar todos juntos. Además, al lado de Trimestral y Anual mostrar el % de ahorro frente a pagar el mensual (pase libre) mes a mes y un precio sugerido según un descuento objetivo que configura el administrador (dueño), aplicable con un toque. Avisar sin bloquear si el anual sale más caro por mes que el trimestral, si un plan largo sale más caro que mes a mes o si el descuento pasa el 30 %.

**Aceptación:** Edito los 4 precios, espero más de un minuto o cambio de pestaña y no se pierde nada; guardo todos juntos. Con mensual $50.000 y objetivos 10 %/20 %, se sugieren $135.000 y $480.000 y se ve el % real de los precios cargados; los avisos aparecen en los casos descritos.

**Notas técnicas:** Surgió en el QA manual de GA-01. Decisiones del usuario: % de ahorro + precio sugerido; descuentos objetivo configurables por el dueño (columna nueva en public.gimnasio); avisos sin bloquear. Referencia: en Argentina (nov 2026) el mensual ronda $50.000. Causa del bug: src/data/store.tsx refresh en focus/intervalo + useEffect([prices]) en Configuracion.tsx. Revisión 26/11/2026: Confirmado en el code review: la carga completa periódica del store crea un objeto `prices` nuevo y el useLayoutEffect([prices]) de Configuracion.tsx pisa el borrador. Además el aviso de cambios sin guardar está desconectado (`<Precios onPendientes={() => {}} />`).

## GA-32 · Épica · Dashboard de inicio

- tipo: Feature
- area: Inicio
- prioridad: P1
- esfuerzo: XL
- decision: No
- depende:
- estado: En curso
- responsable:
- branch: maxi
- pr:

**Alcance:** Que el administrador, apenas entra, vea cómo está el gimnasio: números del día, atajos, ingresos en vivo, alertas y asistencia, y pueda buscar un alumno al instante.

**Aceptación:** Con el panel abierto, un ingreso por la puerta aparece en menos de 10 s sin recargar, y desde el Inicio se llega a cobrar, dar de alta o buscar a un alumno en un solo paso.

**Notas técnicas:** Épica · Must 4 historias (12 pts) · Should 3 historias (9 pts) · Could 2 historias (13 pts) · Puntos totales: 34. Casi toda hecha con el dashboard nuevo (GA-30) y los widgets (GA-29). Falta el aforo con capacidad, los aptos médicos y las clases de hoy: no existen los datos todavía. Revisión 26/11/2026: 6 de 9 subtareas hechas. El «en vivo» es por polling, no realtime: confirmar si alcanza para los <10 s de la aceptación.

## GA-34 · Dashboard · Aforo en vivo con capacidad máxima

- tipo: Feature
- area: Inicio
- prioridad: P2
- esfuerzo: M
- decision: No
- depende:
- estado: Pendiente
- responsable:
- branch:
- pr:

**Alcance:** Como administrador quiero ver cuántas personas hay entrenando respecto de la capacidad del gimnasio, para saber cuándo está lleno.

**Aceptación:** En Configuración se carga la capacidad; el Inicio muestra "34 de 80" con una barra que cambia de color al pasar el 80 % y 100 %.

**Notas técnicas:** Épica: GA-32 · MoSCoW: Should · Puntos: 3. Parte hecha: el widget "Personas en el gimnasio" cuenta quiénes están (entran y se descuentan a la hora y 45 min). Falta la capacidad (campo nuevo en Configuración) y la barra.

## GA-38 · Dashboard · Alertas de aptos médicos

- tipo: Feature
- area: Inicio
- prioridad: P3
- esfuerzo: M
- decision: Sí
- depende:
- estado: Pendiente
- responsable:
- branch:
- pr:

**Alcance:** Como administrador quiero que me avise qué aptos médicos vencen o faltan, para cumplir con lo que exige el gimnasio.

**Aceptación:** Cada alumno tiene fecha de apto médico; el Inicio muestra los vencidos y los que vencen en 30 días.

**Notas técnicas:** Épica: GA-32 · MoSCoW: Could · Puntos: 5. Requiere campo nuevo en la ficha del alumno (apto médico y vencimiento) y migración en schema.sql. Decisión: si es obligatorio para entrar o solo un aviso.

## GA-40 · Dashboard · Clases de hoy

- tipo: Feature
- area: Inicio
- prioridad: P3
- esfuerzo: L
- decision: Sí
- depende:
- estado: Pendiente
- responsable:
- branch:
- pr:

**Alcance:** Como administrador quiero ver las clases del día con sus cupos, para saber cuáles están llenas.

**Aceptación:** El Inicio lista cada clase de hoy con horario, profesor y "inscriptos / cupo".

**Notas técnicas:** Épica: GA-32 · MoSCoW: Could · Puntos: 8. No existe el módulo de clases (horarios, cupos e inscripciones). Hay que decidir si se hace: es una épica aparte. Quedó fuera del diseño de GA-30.

## GA-42 · Épica · Personalizar inicio

- tipo: Feature
- area: Configuración
- prioridad: P1
- esfuerzo: XL
- decision: No
- depende:
- estado: En curso
- responsable:
- branch: maxi
- pr:

**Alcance:** Que cada usuario arme su Inicio con una galería de widgets: los arrastra a una grilla, los mueve, los redimensiona y los quita, y el diseño queda guardado en su cuenta, con un diseño por defecto según el rol y solo los widgets que su rol puede ver.

**Aceptación:** Cada usuario arma su Inicio, lo ve igual desde otra PC y solo encuentra en la galería lo que sus permisos le dejan ver.

**Notas técnicas:** Épica · Must 4 historias (18 pts) · Should 1 historia (3 pts) · Could 0 historias · Puntos totales: 21. Hecha para el administrador (GA-29). Falta el Inicio del entrenador: hoy no lo tiene, así que el diseño por defecto por rol y el filtro por permisos quedan pendientes hasta definirlo. Revisión 26/11/2026: 3 de 5 subtareas hechas. Faltan GA-46 y GA-47.

## GA-46 · Personalizar · Widgets filtrados por permisos

- tipo: Feature
- area: Configuración
- prioridad: P1
- esfuerzo: M
- decision: Sí
- depende:
- estado: Pendiente
- responsable:
- branch:
- pr:

**Alcance:** Como administrador quiero que cada usuario solo vea en la galería los widgets que su rol puede ver, para no mostrar plata ni datos que no le corresponden.

**Aceptación:** Un entrenador sin permiso de cobros no ve widgets de recaudación ni pagos en la galería ni en su Inicio, aunque los tuviera guardados; el servidor no entrega esos datos.

**Notas técnicas:** Épica: GA-42 · MoSCoW: Must · Puntos: 5. Cada widget necesita un permiso asociado (CATALOGO en src/lib/widgets.ts). Los datos ya los protege la base (RLS); falta filtrar la galería y descartar lo guardado que ya no corresponda. Probar con el criterio de la auditoría de seguridad.

## GA-47 · Personalizar · Diseño por defecto según el rol

- tipo: Feature
- area: Configuración
- prioridad: P2
- esfuerzo: M
- decision: Sí
- depende: GA-46
- estado: Pendiente
- responsable:
- branch:
- pr:

**Alcance:** Como entrenador o recepcionista quiero que mi Inicio arranque con los widgets que me sirven según mi rol, para no empezar de cero.

**Aceptación:** Un usuario nuevo de cada rol ve su diseño por defecto; "Restablecer" vuelve al de su rol.

**Notas técnicas:** Épica: GA-42 · MoSCoW: Should · Puntos: 3. Hoy solo el administrador tiene Inicio (hay un único diseño por defecto). Decisión: qué ve cada rol y si el entrenador tiene Inicio. Respetar el criterio de privacidad: el entrenador no ve plata.

## GA-48 · Épica · Biblioteca de rutinas generales

- tipo: Feature
- area: Rutinas
- prioridad: P1
- esfuerzo: XL
- decision: No
- depende:
- estado: En curso
- responsable:
- branch:
- pr:

**Alcance:** Que el entrenador arme una biblioteca de rutinas generales (con días, bloques y ejercicios completos) y una biblioteca de ejercicios con video y filtros, para reutilizarlas con cualquier alumno.

**Aceptación:** El entrenador crea una rutina de 3 días con bloques, la duplica, la archiva y la reutiliza; busca ejercicios por músculo y equipo y ve el video de cada uno.

**Notas técnicas:** Épica · Must 3 historias (24 pts) · Should 4 historias (13 pts) · Could 0 historias · Puntos totales: 37. Hoy existen rutinas con ejercicios (series, repeticiones, peso, descanso y detalle por serie) y fotos de ejercicios. Esta épica amplía GA-08 (más herramientas para el entrenador): al tomarla, conviene partir GA-08 en estas historias. Revisión 26/11/2026: 3 de 12 subtareas hechas (GA-49, GA-50, GA-54).

## GA-51 · Rutinas · Duplicar rutina

- tipo: Feature
- area: Rutinas
- prioridad: P2
- esfuerzo: S
- decision: No
- depende:
- estado: Pendiente
- responsable:
- branch:
- pr:

**Alcance:** Como entrenador quiero duplicar una rutina, para armar una variante sin empezar de cero.

**Aceptación:** Duplicar crea una copia editable llamada "Copia de …" con todos sus días, bloques y ejercicios.

**Notas técnicas:** Épica: GA-48 · MoSCoW: Should · Puntos: 2. Parte hecha: se pueden duplicar un día y un ejercicio dentro de la rutina. Falta duplicar la rutina entera desde la lista. Revisión 26/11/2026: Casi hecha: Rutinas → menú «Duplicar» copia la rutina con su plan (Rutinas.tsx). Falta el nombre «Copia de …» (hoy sale «… (copia)») y un test que confirme que copia días, bloques y ejercicios.

## GA-52 · Rutinas · Archivar y restaurar

- tipo: Feature
- area: Rutinas
- prioridad: P2
- esfuerzo: M
- decision: No
- depende:
- estado: Pendiente
- responsable:
- branch:
- pr:

**Alcance:** Como entrenador quiero archivar rutinas que ya no uso sin perder a quién se las asigné, para mantener la biblioteca ordenada.

**Aceptación:** Una rutina archivada no aparece al asignar ni en la lista principal, se ve en "Archivadas" y se puede restaurar; los alumnos que ya la tienen no pierden su rutina.

**Notas técnicas:** Épica: GA-48 · MoSCoW: Should · Puntos: 3. Columna de estado (activa / archivada) en lugar de borrar.

## GA-53 · Ejercicios · Biblioteca de ejercicios

- tipo: Feature
- area: Rutinas
- prioridad: P1
- esfuerzo: L
- decision: No
- depende:
- estado: Pendiente
- responsable:
- branch:
- pr:

**Alcance:** Como entrenador quiero una biblioteca de ejercicios (nombre, músculo, equipo, descripción), para no escribirlos cada vez.

**Aceptación:** Al armar una rutina se elige un ejercicio de la biblioteca o se crea uno nuevo; editar un ejercicio de la biblioteca no rompe las rutinas ya armadas.

**Notas técnicas:** Épica: GA-48 · MoSCoW: Must · Puntos: 8. Primera versión hecha como lista fija en el código (src/lib/biblioteca.ts, 28 ejercicios con músculo, patrón, equipo, músculos secundarios y pasos). Falta pasarla a una tabla propia, poder crear y editar ejercicios y migrar los de las rutinas anteriores. Revisión 26/11/2026: Parcial: hay una lista fija de ejercicios (src/lib/biblioteca.ts) que usan el editor y el asistente. Falta la tabla propia para crear y editar.

## GA-55 · Ejercicios · Video de cada ejercicio

- tipo: Feature
- area: Rutinas
- prioridad: P2
- esfuerzo: M
- decision: Sí
- depende: GA-53
- estado: Pendiente
- responsable:
- branch:
- pr:

**Alcance:** Como entrenador quiero asociar un video a cada ejercicio (subido o por enlace), para que el alumno vea cómo se hace.

**Aceptación:** El alumno ve el video dentro del ejercicio; si no hay video se ve la foto. El video no frena la carga de la rutina.

**Notas técnicas:** Épica: GA-48 · MoSCoW: Should · Puntos: 5. El detalle del ejercicio ya tiene el lugar del video (hoy solo se ve la sigla del músculo). Falta subir o enlazar el video. Decisión: archivos o enlaces.

## GA-56 · Épica · Asignación de rutinas

- tipo: Feature
- area: Rutinas
- prioridad: P1
- esfuerzo: XL
- decision: No
- depende:
- estado: Pendiente
- responsable:
- branch:
- pr:

**Alcance:** Que el entrenador asigne rutinas a muchos alumnos a la vez, a grupos o automáticamente a los nuevos, con fechas, aviso al alumno y control de versiones cuando la rutina se edita.

**Aceptación:** El entrenador asigna una rutina a 40 alumnos de un grupo en un solo paso, cada uno la recibe con su aviso, y al editar la rutina elige si el cambio llega a los que ya la tienen.

**Notas técnicas:** Épica · Must 3 historias (16 pts) · Should 3 historias (16 pts) · Could 0 historias · Puntos totales: 32. Hoy una rutina se asigna alumno por alumno. Desarrolla GA-09 (enviar rutinas a todos y a personalizados) y se apoya en GA-10 (alumnos por entrenador). Modelo posible: tabla de asignaciones (rutina, destino, desde, hasta). Revisión 26/11/2026: Solo avanzó GA-62. GA-57 a GA-61 sin empezar.

## GA-57 · Asignación · Masiva a alumnos elegidos

- tipo: Feature
- area: Rutinas
- prioridad: P1
- esfuerzo: M
- decision: No
- depende:
- estado: Pendiente
- responsable:
- branch:
- pr:

**Alcance:** Como entrenador quiero elegir varios alumnos y asignarles una rutina de una vez, para no hacerlo uno por uno.

**Aceptación:** Se seleccionan alumnos en la lista (con buscador) y se asigna; el resumen dice cuántos la recibieron y a cuántos se les reemplazó otra.

**Notas técnicas:** Épica: GA-56 · MoSCoW: Must · Puntos: 5. Una sola operación en la base (no un pedido por alumno).

## GA-58 · Asignación · Por grupos

- tipo: Feature
- area: Rutinas
- prioridad: P2
- esfuerzo: M
- decision: Sí
- depende: GA-57
- estado: Pendiente
- responsable:
- branch:
- pr:

**Alcance:** Como entrenador quiero asignar una rutina a un grupo (plan, género, nivel o entrenador), para llegar a todos los que corresponde.

**Aceptación:** Elegir un grupo muestra cuántos alumnos incluye antes de confirmar; los alumnos que cambian de grupo no reciben la rutina retroactivamente.

**Notas técnicas:** Épica: GA-56 · MoSCoW: Should · Puntos: 5. Decisión: qué grupos existen. Por género depende de H5_1; por entrenador, de GA-10.

## GA-59 · Asignación · Automática a alumnos nuevos

- tipo: Feature
- area: Rutinas
- prioridad: P2
- esfuerzo: M
- decision: No
- depende: GA-57
- estado: Pendiente
- responsable:
- branch:
- pr:

**Alcance:** Como administrador quiero definir una rutina inicial que se asigne sola a cada alumno nuevo, para que empiece a entrenar el primer día.

**Aceptación:** Con la regla activa, un alta nueva queda con esa rutina; se puede apagar y no pisa una rutina ya elegida.

**Notas técnicas:** Épica: GA-56 · MoSCoW: Should · Puntos: 3. Regla en Configuración; se aplica en el mismo alta (alta_alumno) en la base.

## GA-60 · Asignación · Fechas de inicio y vencimiento

- tipo: Feature
- area: Rutinas
- prioridad: P1
- esfuerzo: M
- decision: No
- depende: GA-57
- estado: Pendiente
- responsable:
- branch:
- pr:

**Alcance:** Como entrenador quiero indicar desde y hasta cuándo rige una rutina asignada, para planificar bloques de entrenamiento.

**Aceptación:** La rutina aparece al alumno desde su fecha de inicio y deja de ser la actual al vencer; el entrenador ve la lista de próximas a vencer.

**Notas técnicas:** Épica: GA-56 · MoSCoW: Must · Puntos: 3. Usar la zona horaria del gimnasio para las fechas.

## GA-61 · Asignación · Notificación push al alumno

- tipo: Feature
- area: Rutinas
- prioridad: P2
- esfuerzo: L
- decision: Sí
- depende: GA-57
- estado: Pendiente
- responsable:
- branch:
- pr:

**Alcance:** Como alumno quiero recibir un aviso en el celular cuando me asignan o cambian mi rutina, para enterarme sin abrir la app.

**Aceptación:** El alumno que aceptó las notificaciones recibe un aviso con el nombre de la rutina; tocar el aviso abre la rutina. Quien no aceptó no recibe nada.

**Notas técnicas:** Épica: GA-56 · MoSCoW: Should · Puntos: 8. La app ya es PWA. Requiere claves VAPID, suscripciones por dispositivo y una función en el servidor. Decisión: costo y si se usa también para vencimientos.

## GA-63 · Épica · Plan semanal

- tipo: Feature
- area: Calendario
- prioridad: P1
- esfuerzo: XL
- decision: No
- depende:
- estado: En curso
- responsable:
- branch: maxi
- pr:

**Alcance:** Un calendario de lunes a domingo donde cada día tiene una sesión para "Todos" o separada para "Hombres" y "Mujeres". Se puede repetir cada semana y se actualiza solo en la app del alumno según su género. La rutina individual del alumno tiene prioridad sobre el plan semanal.

**Aceptación:** El entrenador arma la semana una vez; cada alumno ve la sesión de hoy según su género, y quien tiene una rutina propia ve la suya.

**Notas técnicas:** Épica · Must 5 historias (23 pts) · Should 1 historia (3 pts) · Could 0 historias · Puntos totales: 26. Desarrolla GA-11 (Calendario con "Armar rutina semanal"): al tomarla conviene cerrar GA-11 como Descartada o fusionarla. Requiere el campo género (GA-06 y GA-07 lo tocan). Regla de prioridad: rutina individual, si no hay, plan semanal. Revisión 26/11/2026: GA-64 parcial; revisar GA-69.

## GA-64 · Plan semanal · Campo género en la ficha del alumno

- tipo: Feature
- area: Alumnos
- prioridad: P1
- esfuerzo: S
- decision: Sí
- depende:
- estado: Pendiente
- responsable:
- branch:
- pr:

**Alcance:** Como recepcionista quiero indicar el género del alumno al darlo de alta y poder cambiarlo, para que su plan semanal sea el que corresponde.

**Aceptación:** El alta y la ficha tienen el campo (masculino, femenino, sin indicar); los alumnos existentes quedan "sin indicar" y se completa de a poco.

**Notas técnicas:** Épica: GA-63 · MoSCoW: Must · Puntos: 2. Parte hecha: el plan usa el sexo que el alumno carga en Ajustes de su app (masculino / femenino; lo demás cuenta como sin género y recibe la sesión de Todos). Falta que el personal lo pueda cargar o corregir en la ficha del alumno. Revisión 26/11/2026: Parcial: el sexo ya se guarda en alumno_ajustes (lo carga el alumno en Ajustes) y la ficha lo muestra en solo lectura. Falta cargarlo en el alta y editarlo desde la ficha.

## GA-70 · Alumno: ver el día de la rutina (días y bloques)

- tipo: Feature
- area: Alumnos
- prioridad: P1
- esfuerzo: L
- decision: Sí
- depende:
- estado: Pendiente
- responsable:
- branch:
- pr:

**Alcance:** La app del alumno todavía lee la rutina como una lista simple: de una rutina armada con días y bloques solo ve el Día 1. Que el alumno vea y elija el día, los bloques, las superseries y circuitos, las notas y las alternativas.

**Aceptación:** Un alumno con una rutina de 3 días ve los tres, entrena el que elige y su historial guarda cuál hizo. Las superseries se ven agrupadas.

**Notas técnicas:** Decisión: cómo se elige el día (el que sigue, o a mano). Se conecta con GA-68 y GA-69 (plan semanal). Revisión 26/11/2026: Parcial: el alumno ya elige el día, ve superseries y notas (MisRutinas.tsx, Workout.tsx). Faltan las alternativas y confirmar que el historial guarde el día.

## GA-71 · Rutinas: pasar las rutinas anteriores al editor nuevo

- tipo: Mejora
- area: Rutinas
- prioridad: P2
- esfuerzo: M
- decision: No
- depende:
- estado: Pendiente
- responsable:
- branch:
- pr:

**Alcance:** Las rutinas armadas antes (lista simple, con fotos de máquina y series divididas) se siguen editando con el editor anterior. Convertirlas al editor nuevo sin perder fotos ni el detalle por serie.

**Aceptación:** Abro una rutina anterior, la paso al editor nuevo y conserva ejercicios, series y descansos; las fotos no se pierden.

**Notas técnicas:** Las fotos y el detalle por serie hoy no existen en el editor nuevo: hay que decidir cómo se muestran antes de convertir. Revisión 26/11/2026: Parcial: existe planDesdeEjercicios (src/lib/planRutina.ts) pero nadie lo usa. Al convertir hoy se perderían las fotos y el detalle por serie.

## GA-72 · Marca: manifest dinámico (nombre e íconos de la PWA)

- tipo: Mejora
- area: Configuración
- prioridad: P2
- esfuerzo: M
- decision: Sí
- depende:
- estado: Pendiente
- responsable:
- branch:
- pr:

**Alcance:** Hoy el nombre y el nombre corto de la PWA salen del build. Servir /manifest.webmanifest desde una función que lea marca_publica (con respaldo de GymAccess y sin 5xx), con manifest false en VitePWA, rewrite antes del catch-all y el servidor de preview para los e2e. Un nombre cambiado no se garantiza en celulares que ya instalaron la app.

**Aceptación:** GET /manifest.webmanifest devuelve el nombre de la marca; si la base falla devuelve el manifest de GymAccess con no-store; dist no trae manifest.webmanifest ni el precache de sw.js lo incluye.

**Notas técnicas:** Es el PR 1b del plan B4/B5 (.omc/plans/ralplan-b4-b5.md, sección 3). Pide aceptar la decisión D13.

## GA-73 · Marca: íconos de la PWA desde el logo subido

- tipo: Mejora
- area: Configuración
- prioridad: P3
- esfuerzo: M
- decision: No
- depende:
- estado: Pendiente
- responsable:
- branch:
- pr:

**Alcance:** Generar los íconos de la app instalada a partir del logo que sube el dueño. Hoy los íconos son archivos del deploy.

**Aceptación:** Subir un logo en Configuración → Marca actualiza los íconos de la PWA sin un deploy.

**Notas técnicas:** Pide procesar imágenes en el servidor y los íconos maskable no salen bien de un logo cualquiera; va con el script de provisioning (GA-23).

## GA-74 · Alumno: cambiar su propio PIN o activar la cuenta con un código de un solo uso

- tipo: Mejora
- area: App del alumno
- prioridad: P2
- esfuerzo: L
- decision: Sí
- depende:
- estado: Pendiente
- responsable:
- branch:
- pr:

**Alcance:** Hoy el PIN lo genera recepción y queda impreso o en un chat hasta que se regenere. Que el socio elija su PIN (o lo cambie en el primer ingreso), o que entre con un código de un solo uso y elija el suyo.

**Aceptación:** Un socio puede cambiar su PIN desde la app sin pasar por recepción, o activar su cuenta con un código que vence y se usa una sola vez; el PIN impreso deja de servir.

**Notas técnicas:** Es la Opción B del plan B4/B5 (.omc/plans/ralplan-b4-b5.md, decisión D10): flujo de autenticación nuevo (tabla, vencimiento, pantalla). El link o código viaja por el mismo WhatsApp. Revisión 26/11/2026: Parcial: el alumno ya activa la cuenta con un código de recepción de un solo uso y elige su PIN, y existe «Olvidé mi PIN» (0b76216, 8f6f9a3). Falta cambiar el PIN desde la app con la sesión iniciada.

## GA-75 · Ingreso del alumno: límite por IP y PIN de 8 dígitos

- tipo: Mejora
- area: Seguridad
- prioridad: P2
- esfuerzo: M
- decision: Sí
- depende:
- estado: Pendiente
- responsable:
- branch:
- pr:

**Alcance:** Bajar más el riesgo de fuerza bruta sobre el PIN: límite de intentos por IP leyendo los encabezados de la petición (hay que verificar que Supabase los fije y que no se puedan falsear) y/o PIN de 8 dígitos, que divide el riesgo por 100.

**Aceptación:** Una IP no puede probar PINs en masa aunque cambie de DNI, y el «ocupado» provocado por 60 fallos globales deja de frenar a los demás socios.

**Notas técnicas:** Decisión D11-b y D11-c del plan B4/B5. Hoy el techo es 60 fallos cada 10 minutos entre todos y bloqueo progresivo por DNI (ver SEGURIDAD.md). Revisión 26/11/2026: Hoy hay freno global (60 fallos en 10 min) y bloqueo escalonado por DNI (15 min, 1 h, 24 h). Ojo: como el DNI no es secreto, cualquiera puede bloquear a un socio 24 h a propósito (ver GA-80).

## GA-76 · Cobros: el alta de alumno no respeta los topes de monto

- tipo: Bug
- area: Cobros
- prioridad: P0
- esfuerzo: S
- decision: No
- depende:
- estado: Pendiente
- responsable:
- branch:
- pr:

**Alcance:** alta_alumno acepta cualquier monto mayor a cero: un entrenador con permiso de altas puede dar de alta un plan anual cobrando $1, el mismo agujero que registrar_cobro y cobrar ya cierran (SEGURIDAD.md, punto 5). Aplicar en alta_alumno los mismos topes: entrenador hasta 30 % de descuento, nadie más de 3 veces el precio.

**Aceptación:** Un entrenador con puede_alta que da de alta con un monto menor al 70 % del precio recibe el error de siempre; el administrador sí puede. Nadie puede cobrar más de 3 veces el precio. Test pgTAP para los dos topes en alta_alumno.

**Notas técnicas:** Encontrado en el code review del 26/11/2026. supabase/schema.sql, alta_alumno: `v_total := coalesce(p_monto, v_precio)` sin topes. Copiar el bloque de registrar_cobro (`ceil(v_precio * 0.7)` y `v_precio * 3`).

## GA-77 · Panel: errores que se tragan o se muestran como otra cosa

- tipo: Bug
- area: Panel
- prioridad: P1
- esfuerzo: M
- decision: No
- depende:
- estado: Pendiente
- responsable:
- branch:
- pr:

**Alcance:** Varios lugares del panel ocultan un error o lo muestran como un estado normal: (1) Credenciales: generar códigos no tiene catch, si falla no se ve nada; (2) auth.tsx: si getSession falla el panel queda cargando para siempre, y en el login un corte de red se informa como «no tenés acceso» y cierra la sesión; (3) ficha del alumno: si falla el historial dice «nunca entrenó» y lo marca inactivo; (4) Productos: un error de movimientos se ve como «Sin movimientos» y una respuesta vieja puede pisar la del producto elegido.

**Aceptación:** Con la red cortada, cada pantalla muestra un error con «Reintentar» en vez de un dato falso; el panel nunca queda cargando sin fin; cambiar rápido de producto siempre muestra los movimientos del elegido.

**Notas técnicas:** Encontrado en el code review del 26/11/2026. src/pages/admin/Credenciales.tsx (generar, try/finally sin catch), src/data/auth.tsx (getSession sin catch; login ignora el error de leerPersonal), src/pages/admin/AlumnoDetalle.tsx (catch del historial), src/pages/admin/Productos.tsx (movimientosDe sin catch visible ni cancelación).

## GA-78 · Detalles: orden por DNI y texto del largo de contraseña

- tipo: Bug
- area: Alumnos
- prioridad: P3
- esfuerzo: S
- decision: No
- depende:
- estado: Pendiente
- responsable:
- branch:
- pr:

**Alcance:** El orden por DNI de la lista de Alumnos compara texto: un DNI de 7 números queda después de uno de 8. El mensaje de contraseña corta dice «al menos 6 caracteres» pero el mínimo es 12.

**Aceptación:** El orden por DNI es numérico (9.876.543 antes que 10.123.456). El mensaje dice 12 caracteres (usa MIN_CLAVE).

**Notas técnicas:** Encontrado en el code review del 26/11/2026. src/lib/ordenAlumnos.ts (dni.cmp), src/lib/supabase.ts (errMsg).

## GA-79 · Rutinas: borrar el editor viejo que ya no se usa

- tipo: Deuda
- area: Rutinas
- prioridad: P3
- esfuerzo: S
- decision: No
- depende:
- estado: Pendiente
- responsable:
- branch:
- pr:

**Alcance:** src/pages/admin/RutinaEditor.tsx no lo importa nadie desde el editor por días y bloques (RutinaPlan) y duplica la lógica de fotos.

**Aceptación:** El archivo y su CSS sin uso se borran; lint, tipos, tests y build pasan.

**Notas técnicas:** Encontrado en el code review del 26/11/2026. Confirmar antes que ninguna ruta lo cargue de forma diferida.

## GA-80 · Reglas de cobro y acceso para definir

- tipo: Investigación
- area: Cobros
- prioridad: P2
- esfuerzo: S
- decision: Sí
- depende:
- estado: Pendiente
- responsable:
- branch:
- pr:

**Alcance:** Decisiones de producto que salieron del code review: (1) un entrenador puede renovar una cuota sin cobrar nada (queda como deuda): ¿se permite o se exige rol de admin para pagar $0?; (2) anular un cobro que también saldó deudas viejas deja esos pagos vivos: ¿está bien?; (3) borrar un alumno borra en cascada sus cobros y pagos y descuadra cajas cerradas: ¿pasar a baja lógica o restrict?; (4) 15 PIN mal bloquean al socio 24 h, y como el DNI no es secreto cualquiera puede hacerlo a propósito.

**Aceptación:** Una decisión anotada para cada punto y, si hace falta, tareas nuevas en el backlog.

**Notas técnicas:** Decidido (26/11/2026), punto (3): la ficha tiene «Dar de baja» (se conserva todo y se puede reactivar) y «Borrar alumno» (los cobros y pagos quedan sin nombre, las cajas no cambian). Lo hacen el administrador y los entrenadores con permiso de altas. Los puntos (1), (2) y (4) siguen pendientes. Code review del 26/11/2026. supabase/schema.sql: cobrar (pagos vacíos), anular_cobro (solo anula pagos con cobro_id del cobro), FK on delete cascade de cobros y pagos, alumno_ingresar (v_bloqueo). Relacionada con GA-75.

## GA-81 · Entrenamiento: superseries, orden libre, descanso editable, máximos y calculadora de discos

- tipo: Diseño
- area: Rutinas
- prioridad: P1
- esfuerzo: XL
- decision: Sí
- depende: GA-70
- estado: En curso
- responsable:
- branch: docs/GA-81-entrenamiento
- pr:

**Alcance:** Rediseñar la lógica de rutinas y de entrenar en la app del alumno: superseries por vueltas, notas del alumno, modo de carga (barra, mancuernas por lado, una mancuerna, máquina, peso corporal + lastre), descanso editable con sonido y vibración, volver atrás y orden libre, escribir reps y kg tocando el número, series por % del máximo, seguimiento de máximos de los 5 básicos y calculadora de % / 1RM / discos configurable por gimnasio. Integra lo hecho en la copia local GymStatsPersonal.

**Aceptación:** Propuesta de lógica y datos aprobada, mockups decididos y tareas de construcción cargadas en el backlog.

**Notas técnicas:** Propuesta en docs/propuestas/GA-81-entrenamiento.md. Primero la lógica, después el diseño (mockups) y al final la construcción.

## GA-82 · Entrenar: superseries por vueltas, orden libre, descanso editable y escribir los números

- tipo: Feature
- area: Rutinas
- prioridad: P1
- esfuerzo: L
- decision: No
- depende: GA-81
- estado: En revisión
- responsable:
- branch: feat/GA-82-entrenar
- pr: https://github.com/MAXISD007/GymAccess/pull/7

**Alcance:** Núcleo puro de la sesión (lib/entreno: grupos y sesión), superseries por vueltas (también desde el plan por días), orden libre con vuelta al salteado, deshacer y corregir series, descanso editable (−15/+15/tiempos) en pantalla completa o barra con bloqueo de «Serie lista», aviso con sonido, vibración y pantalla encendida (configurables), y NumEdit para escribir reps y kg. Pantalla según los mockups de GA-81 (entrenar.html).

**Aceptación:** Con A1 y A2 de 3 series se hace A1, A2 y recién ahí descansa (el descanso de A2); salto del 1 al 3 y al terminar vuelvo al 2; deshacer y corregir una serie; −15/+15/3:00 cambian solo ese descanso; durante el descanso no se puede marcar la serie; suena y vibra con la app abierta y se apaga desde Ajustes.

**Notas técnicas:** Propuesta: docs/propuestas/GA-81-entrenamiento.md (T1, T2, T3, T4 y T11).

## GA-83 · Entrenar: modo de carga (mancuernas, barra, peso corporal) y notas del alumno

- tipo: Feature
- area: Rutinas
- prioridad: P1
- esfuerzo: M
- decision: No
- depende: GA-82
- estado: Pendiente
- responsable:
- branch:
- pr:

**Alcance:** Modo de carga por ejercicio (barra, par, una mancuerna, máquina, peso corporal + lastre) con su texto y volumen real; nota fija por ejercicio y nota del día, visibles para el profe en la ficha.

**Aceptación:** Press con mancuernas muestra 2 × 15 · 30 total y el volumen suma 30; remo a un brazo se marca una; escribo una nota fija y la veo la próxima vez; el profe la ve en la ficha.

**Notas técnicas:** Propuesta GA-81 (T5 y T6).

## GA-84 · Máximos de los 5 básicos, discos del gimnasio y calculadora

- tipo: Feature
- area: Rutinas
- prioridad: P1
- esfuerzo: L
- decision: No
- depende: GA-82
- estado: Pendiente
- responsable:
- branch:
- pr:

**Alcance:** Máximo probado + estimado (Epley; dominadas con peso corporal) con historial en Mis máximos; configuración de barras y discos por gimnasio; calculadora en popup (discos con gráfico, % del máximo y 1RM) desde entrenar y desde Inicio.

**Aceptación:** Cargo 100 probado en banca y después 95×3: el vigente pasa a 104,5 estimado; el admin saca los discos de 25 y la calculadora no los usa; 87,5 en barra de 20 → por lado 25 + 5 + 2,5 + 1,25 con sus colores.

**Notas técnicas:** Propuesta GA-81 (T7, T8 y T9).

## GA-85 · Editor de series: kg, % del máximo, autoajuste y fallo; arrastrar y colapsar

- tipo: Feature
- area: Rutinas
- prioridad: P1
- esfuerzo: L
- decision: No
- depende: GA-84
- estado: Pendiente
- responsable:
- branch:
- pr:

**Alcance:** Prescripción por ejercicio (kg fijos, pirámide al % del máximo, AA que autocompleta con la última vez, series al fallo); editor de series compartido en PC y celular, también en el plan por días; ordenar arrastrando y colapsar ejercicios. Las rutinas se arman siempre para todos (solo %).

**Aceptación:** Armo banca 5@50 … 1@85 + 1@70 al fallo; el alumno con máximo 100 ve 50 … 85 y 70 kg; un AA arranca con lo de la última vez; arrastro el 5 al primer lugar y «Colapsar todo» deja una línea por ejercicio.

**Notas técnicas:** Propuesta GA-81 (T10, T12 y T13).

## GA-86 · Modalidades de entrenamiento por gimnasio (lógica, sin pantalla)

- tipo: Feature
- area: Rutinas
- prioridad: P3
- esfuerzo: M
- decision: No
- depende: GA-81
- estado: Pendiente
- responsable:
- branch:
- pr:

**Alcance:** Configuración por gimnasio (apagada por defecto) con dos modalidades de nombre libre; cada alumno elige la suya sin importar el sexo; el plan semanal arma dos sesiones por día. Solo datos y lógica, sin pantalla hasta confirmar.

**Aceptación:** Apagada nada cambia; prendida, el plan semanal arma dos sesiones y cada alumno recibe la de su modalidad (tests de la lógica).

**Notas técnicas:** Propuesta GA-81 (T14). Redefine GA-06, GA-07 y GA-64.
