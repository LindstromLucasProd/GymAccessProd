# Auditoría del flujo del alumno

**Fecha:** 26/11/2026 · **Rama:** `main` (`9c5254c`) · **Entorno:** `localhost:5173` (dev) y `localhost:4173` (build + preview, para la PWA) contra el Supabase en la nube de prueba.

## 1. Resumen ejecutivo

La base es buena: la sesión de entrenamiento sobrevive a una recarga, el guardado se reintenta sin duplicar, la base está cerrada a la clave pública y el tema claro y oscuro está completo. Los problemas se concentran en tres lugares, y los tres pegan en el celular dentro del gimnasio:

1. **Sin conexión.** La app afirma cosas falsas, no deja retomar el entrenamiento y el aviso tapa la barra superior.
2. **Pérdida o distorsión de datos.** Cerrar sesión, el botón Atrás y el cambio de unidad borran o alteran cosas sin avisar.
3. **Pantallas chicas.** Hay desborde horizontal en Inicio y nombres ilegibles en el editor de rutinas.

Aparte, hay un problema de backend que conviene corregir primero: **un alumno puede dejar sin panel a todo el personal** (A-01).

| Severidad | Cantidad |
| --------- | -------- |
| Crítica   | 0        |
| Alta      | 11       |
| Media     | 21       |
| Baja      | 31       |

### Lo primero que arreglaría

| Orden | Qué                                                                       | Por qué                                             | Esfuerzo estimado |
| ----- | ------------------------------------------------------------------------- | --------------------------------------------------- | ----------------- |
| 1     | A-01: validar cada ejercicio en la base y filtrar filas malas en el panel | Un solo alumno afecta a todo el gimnasio            | Chico             |
| 2     | A-05 y A-06: día equivocado y estado de la rutina equivocada              | Se ven en la pantalla principal                     | Chico             |
| 3     | A-02: confirmar antes de cerrar sesión                                    | Pérdida de datos con un toque                       | Chico             |
| 4     | A-09 y A-10: desbordes en móvil                                           | CSS puntual                                         | Chico             |
| 5     | A-03, A-04 y A-08: experiencia sin conexión                               | Hay que guardar los datos del alumno en el teléfono | Medio             |
| 6     | A-07 y A-11: borrador de rutina y altura                                  | Pérdida o alteración de datos                       | Medio             |

Los esfuerzos son una estimación a ojo, no una medición.

## 2. Cómo se hizo

- **Planificación:** un subagente Opus armó el inventario y los checklists.
- **Ejecución:** tres subagentes Sonnet en paralelo.
  - Navegador (chrome-devtools): recorrido visual y funcional.
  - Código del frontend: lógica, accesibilidad, rendimiento y tests.
  - Seguridad y backend: RPCs, RLS, sesión y asistente.
- **Verificación propia:** releí en el código A-01, A-02, A-03 y A-05, y miré las capturas de A-08, A-09 y A-10.
- **Alcance del móvil:** es la prioridad, así que los hallazgos de celular van primero dentro de cada nivel.

**Cómo leer la columna "Evidencia":**

- **Navegador:** se reprodujo en pantalla.
- **Código:** se confirmó leyendo el código, sin ejecutarlo.
- **Plausible:** el código lo permite, pero no se comprobó.

Las capturas están en [`.omc/artifacts/auditoria-alumno/`](../.omc/artifacts/auditoria-alumno/). Esa carpeta está ignorada por git: los enlaces solo funcionan en esta máquina y algunas capturas muestran datos del alumno de prueba.

## 3. Qué tiene disponible un alumno

| Sección          | Ruta                                                           | Funciones                                                                                                                    |
| ---------------- | -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Ingreso          | `/` sin sesión                                                 | Iniciar sesión con DNI y PIN, registrarse con código de recepción, olvidé mi contraseña, tema, WhatsApp, acceso del personal |
| Inicio           | `/`                                                            | Rutina de hoy (profe o plan semanal), semana, gente en el gimnasio, cuota, accesos, menú de perfil, invitación a instalar    |
| Entrenamiento    | `/entrenar`                                                    | Reps y peso, series, descanso, fotos, superserie y tipos de serie, descartar, terminar, reintento de guardado                |
| Barra "en curso" | global                                                         | Tiempo, descanso y vuelta al entrenamiento                                                                                   |
| Historial        | `/historial`                                                   | Totales de 30 días y detalle por entrenamiento                                                                               |
| Mis rutinas      | `/rutinas`, `/rutinas/nueva`, `/rutinas/:id`                   | Hasta 8 rutinas propias: crear, editar, borrar, empezar                                                                      |
| Ajustes          | `/ajustes`                                                     | kg/lb, descanso, edad, peso, altura, sexo                                                                                    |
| Asistente        | `/asistente`                                                   | Preguntas locales (cuota, gente) y chat con IA                                                                               |
| PWA              | global                                                         | Instalar, aviso sin conexión, actualizar                                                                                     |
| Redirecciones    | `/progreso`, `/alumno`, `/alumno/entrenar`, `/instalar`, otras | Van a una ruta válida                                                                                                        |

## 4. Hallazgos altos

| ID       | Dónde                    | Problema y cómo reproducirlo                                                                                                                                                                                                                                                                                                          | Evidencia                                                     | Qué hacer                                                                                |
| -------- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| **A-01** | Base y panel             | `alumno_guardar_entrenamiento` (`supabase/schema.sql:1111`) solo valida que `ejercicios` sea un array con límite de tamaño. Con `[null]`, `src/lib/mapeo.ts:77` lanza `TypeError` y falla **toda** la carga del panel de administradores y entrenadores. No hay pantalla para borrar la fila.                                         | Código, y repro del mapeo en Node. No se escribió en la base  | Validar tipo de cada elemento en SQL; filtrar filas mal formadas en `src/data/store.tsx` |
| **A-02** | Menú de perfil           | "Cerrar sesión" borra el entrenamiento en curso, o terminado y **sin guardar**, con un solo toque y sin confirmar (`StudentApp.tsx:65-70`).                                                                                                                                                                                           | Navegador (en curso), código (sin guardar)                    | Pedir confirmación; no borrar lo que no se guardó                                        |
| **A-03** | PWA                      | Con un entrenamiento en curso, reabrir sin conexión muestra solo "No hay conexión / Reintentar". La sesión está en el teléfono, pero no se puede usar (`StudentApp.tsx:73-87`). Tampoco reintenta solo al volver internet. [Captura](../.omc/artifacts/auditoria-alumno/preview-offline-recarga-390-oscuro.png)                       | Navegador (preview)                                           | Guardar los datos mínimos del alumno y permitir `/entrenar` sin red                      |
| **A-04** | Inicio                   | Si falla la carga del plan semanal dice **"Rutina no asignada por profesor / Crear mi rutina"**, que es falso. No se reintenta al volver internet. Con conexión también parpadea al cargar (unos 235 ms, CLS 0,226). `StudentHome.tsx:49-58`. [Captura](../.omc/artifacts/auditoria-alumno/inicio-sin-guardar-offline-390-oscuro.png) | Navegador                                                     | Estados propios de carga y error; reintentar en `online` y al volver a la app            |
| **A-05** | Inicio, rutina del profe | Dice el día siguiente: **"HOY TE TOCA · VIERNES"** un jueves. `StudentHome.tsx:126` usa `DIAS_LARGOS` (empieza en lunes) con `diaSemana()` (0 = domingo). La rama del plan semanal está bien. [Captura](../.omc/artifacts/auditoria-alumno/inicio-hoy-viernes-simulado-390-oscuro.png)                                                | Navegador, con rutina del profe **simulada en el cliente**    | `DIAS_LARGOS[(diaSemana(today) + 6) % 7]` y un test                                      |
| **A-06** | Inicio                   | La tarjeta principal toma el estado de **otra** rutina. Entrenando una propia muestra "EN CURSO" en la del día; el avance se asocia por cantidad de ejercicios (`:362`) y "ENTRENADA HOY" cuenta cualquier entrenamiento del día (`:70`). [Captura](../.omc/artifacts/auditoria-alumno/inicio-encurso-rutina-propia-390-oscuro.png)   | Navegador ("en curso" con datos reales; "entrenada" simulada) | Comparar por `routineId`                                                                 |
| **A-07** | Editor de rutinas        | El botón Atrás de Android o del navegador descarta todos los cambios sin avisar. El botón "volver" de la app sí pregunta.                                                                                                                                                                                                             | Navegador                                                     | Bloquear la navegación o guardar un borrador local                                       |
| **A-08** | Global, móvil            | El aviso "Sin conexión" tapa el botón volver y el menú de perfil, e intercepta los toques. [Captura](../.omc/artifacts/auditoria-alumno/asistente-offline-375-oscuro.png)                                                                                                                                                             | Navegador                                                     | Que empuje el contenido o vaya abajo                                                     |
| **A-09** | Inicio, 320 a 390 px     | Con un entrenamiento en curso, "Seguir entrenando" no se achica y "Hacer otra rutina" sale de la tarjeta: aparece scroll horizontal. [Captura](../.omc/artifacts/auditoria-alumno/inicio-encurso-360-claro.png)                                                                                                                       | Navegador                                                     | `min-width: 0` o apilar los botones por debajo de 420 px                                 |
| **A-10** | Editor, paso Ejercicios  | A 320 px el nombre del ejercicio queda en una columna de 26 px, con 2 o 3 letras por renglón. También mal a 360 y 375. [Captura](../.omc/artifacts/auditoria-alumno/editor-ejercicios-320-oscuro.png)                                                                                                                                 | Navegador                                                     | Pasar los botones de orden y quitar a otra fila                                          |
| **A-11** | Ajustes                  | Cambiar de unidad altera la altura (171 cm pasa a lb y vuelve como 170) y una altura borrada **reaparece** (`Ajustes.tsx:37-48`). El peso ida y vuelta está bien. [Captura](../.omc/artifacts/auditoria-alumno/ajustes-lb-390-oscuro.png)                                                                                             | Navegador                                                     | Guardar siempre en cm y derivar pies/pulgadas solo para mostrar                          |

## 5. Hallazgos medios

### Experiencia en el celular y funcionamiento

| ID   | Dónde                        | Problema                                                                                                                                                                                                   | Evidencia                              | Qué hacer                                                            |
| ---- | ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------- | -------------------------------------------------------------------- |
| M-01 | Fin de entrenamiento sin red | "Ver mi historial" y "Volver al inicio" quedan deshabilitados; solo se puede reintentar o descartar. No hay timeout, así que con una red colgada podría quedar en "Guardando…"                             | Navegador; lo del timeout es plausible | Permitir salir siempre y agregar timeout                             |
| M-02 | Entrenamiento                | No se puede saltar un ejercicio, volver atrás ni deshacer una serie; "Terminar" no confirma. Con la máquina ocupada hay que cargar datos falsos o descartar todo                                           | Código                                 | Agregar saltar, volver y deshacer                                    |
| M-03 | Entrenamiento                | "SUPERSERIE A1" no alterna con A2: sigue con la serie 2 de A1. [Captura](../.omc/artifacts/auditoria-alumno/entrenar-superserie-390-oscuro.png)                                                            | Navegador                              | Alternar, o explicarlo en pantalla                                   |
| M-04 | Entrenamiento                | Se puede completar y guardar una serie con 0 reps. Las rutinas nuevas arrancan en 0 kg y el peso solo se ajusta con − y +                                                                                  | Navegador                              | Impedir 0 reps y permitir tipear el peso                             |
| M-05 | Guardado                     | Un entrenamiento hecho sin red queda con la fecha en que se sincroniza, no la real (`schema.sql:1117`). Afecta historial, semana y el tope diario                                                          | Código                                 | Enviar la hora de fin y validarla en la base                         |
| M-06 | Guardado                     | La base rechaza más de 30 ejercicios, pero un día por bloques admite más. Esa sesión nunca podría guardarse                                                                                                | Plausible                              | Unificar los límites                                                 |
| M-07 | Apaisado                     | En 844×390 y 667×375 el botón principal tapa reps y peso. En el Asistente el campo de texto queda fuera de la pantalla al abrir. [Captura](../.omc/artifacts/auditoria-alumno/asistente-667x375-claro.png) | Navegador                              | Dos columnas con poco alto; usar `dvh`                               |
| M-08 | Editor de rutinas            | La barra "Siguiente / Guardar" flota 72 px por encima del borde (320 a 412, 667 y 760): deja el hueco de una barra inferior que el alumno no tiene. En 667×375 quedan 231 de 375 px útiles                 | Navegador                              | `bottom: var(--sab)` en el contexto del alumno                       |
| M-09 | Biblioteca de ejercicios     | El buscador toma el foco solo (abriría el teclado) y los 13 filtros ocupan medio alto; en 667×375 se ve un ejercicio. "Agregar" con color de acento se repite en cada fila                                 | Navegador                              | Filtros en una fila, sin foco automático en táctil, botón secundario |
| M-10 | Login táctil                 | El espacio vacío del PIN son 6 puntos grandes, iguales a un PIN completo salvo el color                                                                                                                    | Navegador                              | Puntos huecos y llenos                                               |
| M-11 | Registro                     | Si la activación sale bien pero falla la carga siguiente, dice "Sin conexión", y reintentar da "código ya usado". Solo se sale recargando                                                                  | Código                                 | Separar el error de activación del de carga                          |
| M-12 | Editor de rutinas            | "Rutina guardada" nunca se llega a pintar: el aviso se desmonta al volver a la lista                                                                                                                       | Navegador                              | Mover el aviso a `StudentApp`                                        |
| M-13 | Asistente                    | Sin clave de IA (503) se descubre recién al enviar, y desaparecen el chat, las respuestas locales ya dadas y sus accesos                                                                                   | Navegador                              | Aviso dentro del chat, sin ocultar lo local                          |
| M-14 | Instalar                     | La invitación está al final de Inicio y se marca como vista apenas se monta, así que es fácil no verla nunca. No hay otra forma de instalar desde la app                                                   | Navegador (marca), código (posición)   | Marcarla al verla o cerrarla; dar acceso desde el menú               |

### Visual y accesibilidad

| ID   | Dónde                  | Problema                                                                                                                               | Evidencia              | Qué hacer                                                 |
| ---- | ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ---------------------- | --------------------------------------------------------- |
| M-15 | Global, ambos temas    | El texto terciario no cumple WCAG AA: 2,89:1 en oscuro y 2,83:1 en claro. Se usa en descripciones, REPS/KG, historial y estados vacíos | Navegador y Lighthouse | Subirlo a 4,5:1 o usar el secundario en texto informativo |
| M-16 | Menú de perfil         | Declara `role=menu`, pero no enfoca el primer ítem ni usa flechas; con Tab el foco sale y el menú queda abierto                        | Navegador              | Implementar el patrón o quitar los roles                  |
| M-17 | Inicio, Fin, Historial | El mismo volumen aparece como "5151,8 lb" y "5.152"; "2336,8 kg" sin separador de miles                                                | Navegador              | Un solo formateador                                       |

### Seguridad y rendimiento

| ID   | Dónde   | Problema                                                                                                                                                | Evidencia          | Qué hacer                                             |
| ---- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------ | ----------------------------------------------------- |
| M-18 | Ingreso | La respuesta "bloqueado" solo sale para DNI que existen y tienen PIN (`schema.sql:825`): permite saber quién tiene cuenta, y la deja bloqueada          | Código             | Mismo mensaje y mismo costo de cómputo en ambos casos |
| M-19 | Ingreso | Con solo el DNI se puede bloquear a otra persona hasta 24 h y sostener el freno global. Es un riesgo ya aceptado en `SEGURIDAD.md` (GA-75)              | Código             | Límite por IP                                         |
| M-20 | Base    | Los topes de 10 entrenamientos y 8 rutinas se pueden pasar con pedidos en paralelo (plausible). Además se acepta un plan sin `dias` (`schema.sql:1151`) | Plausible / código | `pg_advisory_xact_lock` e `is distinct from 'array'`  |
| M-21 | Carga   | El alumno descarga todo el panel: `index.js` de **869 kB (257 kB gzip)** más 217 kB de CSS (`main.tsx:13-50`)                                           | Build medido       | `lazy()` para el árbol `/admin`                       |

## 6. Hallazgos bajos

### Visual y textos

| ID   | Problema                                                                                                                                                                                                                                                                                        |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| B-01 | Áreas táctiles menores de 44 px: "cambiar" (48×16), "Olvidé mi contraseña" (123×16), filtros del asistente (32 px de alto), switch kg/lb (56×32), controles del editor y cerrar la invitación (36 px). Dos campos de 15 px (`asistenteRutina.css:579`, `rutinaPlan.css:244`) harían zoom en iOS |
| B-02 | "1 entrenamientos", "1 minutos"; toneladas y horas redondeadas a "0" (`History.tsx:57,62`)                                                                                                                                                                                                      |
| B-03 | Doble punto en las confirmaciones ("se pierden..", "?."); la de borrar no nombra la rutina                                                                                                                                                                                                      |
| B-04 | Emoji de eslabón en "Superserie con el siguiente", contra `DESIGN.md`                                                                                                                                                                                                                           |
| B-05 | 320×568: con "Sin descanso", el botón de descartar desborda 6 px                                                                                                                                                                                                                                |
| B-06 | "Configuración" como título y "Ajustes" en el menú; "Cerrar sesión" parte en dos líneas; DNI sin puntos                                                                                                                                                                                         |
| B-07 | El aviso "Agregá al menos un ejercicio" tapa Atrás y Guardar; el paso Ejercicios queda tildado aun vacío; "Borrar" muy grande arriba al editar                                                                                                                                                  |
| B-08 | Login 844×390: "Seguir" queda fuera (y=444). En código y PIN nuevo no hay "Volver" visible                                                                                                                                                                                                      |
| B-09 | Nombres de ejercicio truncados en Inicio entre 320 y 412 px                                                                                                                                                                                                                                     |
| B-10 | "Altura (pies / pulg.)" parte en dos líneas y desalinea; el asistente corta a 600 caracteres sin contador                                                                                                                                                                                       |
| B-11 | Una rutina propia con 3 series iguales se muestra como "3 series distintas" y oculta el objetivo                                                                                                                                                                                                |
| B-12 | Se filtran textos del profe: "Ver y publicar" y "Nota para el alumno" en el editor del alumno                                                                                                                                                                                                   |
| B-13 | Los íconos de la PWA y `theme_color` siguen en amarillo y negro con la marca violeta activa                                                                                                                                                                                                     |

### Lógica y accesibilidad

| ID   | Problema                                                                                                                                                             |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| B-14 | La confirmación de descartar no recibe foco ni responde a Esc. El motivo de "Empezar" bloqueado está solo en `title`, invisible en táctil                            |
| B-15 | Grupo de sexo sin flechas; visor de fotos sin manejo de foco; la barra "en curso" oculta tiempo y ejercicio al lector de pantalla; el fin del descanso no se anuncia |
| B-16 | El descanso no puede volver a "sin dato"; el switch de unidad parece aplicar al instante pero requiere Guardar; el error se anuncia desde la primera tecla           |
| B-17 | La barra de cuota vencida crece con los días de atraso (`StudentHome.tsx:221`). Además usa `PLANS[m.plan].short` en lugar de `m.planLabel`                           |
| B-18 | "Último mes" se calcula distinto en Inicio (30×24 h) y en Historial (días calendario)                                                                                |
| B-19 | `alumno_datos` se pide dos veces al ingresar; un error de recarga con datos previos no se muestra                                                                    |
| B-20 | Asistente: un 401 no cierra la sesión, no muestra los mensajes restantes, no tiene timeout y el aviso no tiene `role=alert`                                          |
| B-21 | La sesión local se lee sin validar la forma ni vencimiento (una de ayer se retoma); no se sincroniza entre pestañas                                                  |
| B-22 | `/instalar` no tiene ruta y `pages/Instalar.tsx` no se importa: página y QR sin uso                                                                                  |
| B-23 | Sin landmark `main` y sin `robots.txt`                                                                                                                               |
| B-24 | Código con ramas muertas en `PlanHoyCard`; el visor de fotos re-ejecuta su efecto 4 veces por segundo                                                                |

### Seguridad, calidad y documentación

| ID   | Problema                                                                                                                                                                                                              |
| ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| B-25 | Sesión fija de 90 días, sin cambiar PIN ni "cerrar todas". Cerrar sesión sin red no revoca el token y el error se ignora                                                                                              |
| B-26 | El chat del asistente queda en `sessionStorage` después de cerrar sesión                                                                                                                                              |
| B-27 | El asistente acepta turnos "assistant" inventados por el cliente, descuenta cupo aunque falle la IA y no limita por IP                                                                                                |
| B-28 | Asistente: `max_tokens` 700 sin manejar el corte y sin timeout en las RPCs (plausible); usa la zona horaria fija de Buenos Aires; las reglas quedarían bajo el mínimo para que funcione el caché de prompt (estimado) |
| B-29 | La CSP permite `*.supabase.co` en lugar del host del proyecto                                                                                                                                                         |
| B-30 | `pnpm audit --prod`: 3 avisos moderados (2 de `react-router`, 1 de `uuid` vía `exceljs`)                                                                                                                              |
| B-31 | Prettier falla en 10 archivos del alcance; `SEGURIDAD.md` usa nombres de botones viejos ("Es mi primera vez", "Olvidé mi PIN") y menciona dos lockfiles                                                               |

## 7. Análisis por sección

| Sección                  | Lo que está bien                                                                                                                                                                                                 | Lo que falla                                         |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| **Ingreso**              | Validaciones claras (DNI corto, código, PIN débil, no coinciden); un PIN errado no revela si el DNI existe antes del bloqueo; teclado en pantalla en táctil y campo con foco en mouse; entra completo en 320×568 | M-10, M-11, M-18, M-19, B-01, B-08                   |
| **Inicio**               | Jerarquía clara con la rutina como protagonista; tema claro y oscuro coherentes; bien compuesto en desktop                                                                                                       | A-04, A-05, A-06, A-09, M-17, B-09, B-17, B-18       |
| **Entrenamiento**        | Controles grandes y legibles; sobrevive a una recarga; guardado sin duplicados con reintento automático; descartar pide confirmación; dos columnas desde 1000 px                                                 | M-01 a M-07, B-05, B-11, B-14                        |
| **Historial**            | Sin desborde en los 16 tamaños; detalle por serie                                                                                                                                                                | M-15, M-17, B-02, B-18                               |
| **Mis rutinas y editor** | Bloqueo correcto de otra rutina en curso; un id inexistente redirige                                                                                                                                             | A-07, A-10, M-08, M-09, M-12, B-03, B-04, B-07, B-12 |
| **Ajustes**              | Rangos con mensajes claros; acepta coma y punto; se puede quitar el sexo; kg/lb se propaga a toda la app                                                                                                         | A-11, B-06, B-10, B-15, B-16                         |
| **Asistente**            | Las preguntas de cuota y gente responden sin IA; textos saneados y sin registro de contenido en el servidor                                                                                                      | M-07, M-13, B-20, B-26, B-27, B-28                   |
| **PWA**                  | Service worker activo, manifest válido, íconos correctos, la carcasa abre sin red; datos de Supabase siempre por red                                                                                             | A-03, A-08, M-14, B-13, B-22                         |
| **Menú y navegación**    | Esc y clic afuera cierran el menú; las redirecciones viejas funcionan                                                                                                                                            | A-02, M-16, B-23                                     |

## 8. Matriz responsive

**OK** significa sin desborde ni roturas en el barrido o en la captura. Los hallazgos globales (contraste, áreas táctiles) no se repiten en cada celda.

### Móvil (prioridad 1)

| Pantalla                     | 320×568        | 360×640        | 375×667        | 390×844    | 412×915           |
| ---------------------------- | -------------- | -------------- | -------------- | ---------- | ----------------- |
| Ingreso                      | OK             | OK             | OK             | M-10       | OK                |
| Inicio                       | A-09, B-09     | A-09, B-09     | A-09, B-09     | A-09, B-09 | B-09              |
| Entrenamiento                | B-05           | OK             | OK             | OK         | OK                |
| Historial y lista de rutinas | OK             | OK             | OK             | OK         | OK                |
| Editor: ejercicios           | **A-10**, M-08 | **A-10**, M-08 | **A-10**, M-08 | M-08       | A-10 (leve), M-08 |
| Editor: revisar              | M-08           | M-08           | M-08           | M-08       | M-08              |
| Ajustes                      | OK             | OK             | OK             | A-11       | OK                |
| Asistente                    | OK             | OK             | A-08           | M-13       | OK                |

### Apaisado

| Pantalla            | 667×375    | 844×390 |
| ------------------- | ---------- | ------- |
| Ingreso             | OK         | B-08    |
| Inicio              | OK         | OK      |
| Entrenamiento       | M-07       | M-07    |
| Editor              | M-08, M-09 | OK      |
| Asistente           | M-07       | M-07    |
| Historial y Ajustes | OK         | OK      |

### Tablet y desktop

| Pantalla                      | 760 / 761         | 820              | 1024 | 999 / 1000    | 1280          | 1440          | 1920          |
| ----------------------------- | ----------------- | ---------------- | ---- | ------------- | ------------- | ------------- | ------------- |
| Ingreso                       | OK                | OK               | OK   | OK            | OK            | OK            | OK            |
| Inicio                        | OK                | OK               | OK   | OK            | OK            | OK            | OK            |
| Entrenamiento                 | OK                | OK (mucho vacío) | OK   | OK            | OK            | OK            | OK            |
| Historial, Ajustes, Asistente | OK                | OK               | OK   | OK            | OK            | OK            | OK            |
| Editor (pasos 2 y 3)          | M-08 en 760, B-12 | B-12             | B-12 | No verificado | No verificado | No verificado | No verificado |

El editor en tablet se probó en 760, 820 y 1024 (no en 761).

## 9. Revisión técnica

### Comandos

| Comando                                 | Resultado                                |
| --------------------------------------- | ---------------------------------------- |
| `pnpm typecheck`                        | OK                                       |
| `pnpm test`                             | 462 de 462 (30 archivos)                 |
| `pnpm lint`                             | 0 errores, 29 avisos                     |
| `pnpm build`                            | OK, con aviso de chunks de más de 500 kB |
| `prettier --check` (alcance del alumno) | Falla en 10 archivos                     |

### Lighthouse mobile (sobre el servidor de desarrollo)

| Pantalla | Accesibilidad | Buenas prácticas | SEO | Fallas                                   |
| -------- | ------------- | ---------------- | --- | ---------------------------------------- |
| Ingreso  | 98            | 100              | 92  | Falta landmark `main`                    |
| Inicio   | 94            | 100              | 91  | Contraste (4 nodos), landmark; CLS 0,226 |

No se hizo medición de rendimiento (trace); estos puntajes no la incluyen.

### Cobertura de tests

Faltan tests justo donde aparecieron los errores:

- **Frontend:** `session.tsx`, estados de `StudentHome`, pasos de `StudentLogin`, `Ajustes` y `unidades.ts`. El e2e del alumno solo llega al campo DNI.
- **Base (pgTAP):** no se encontraron para `alumno_guardar_entrenamiento`, `alumno_borrar_rutina`, `alumno_guardar_ajustes`, `alumno_plan_hoy`, `alumno_salir`, `asistente_consumir` ni `gimnasio_actividad`.
- **CI:** no se vio que `ci.yml` ejecute `supabase test db`.

### Seguridad: lo que está bien

- Las 15 tablas probadas responden 401 con la clave pública, igual que las funciones internas.
- El DNI se deriva del token; el token es de 256 bits y se guarda como hash.
- PIN y códigos con bcrypt; activar la cuenta cierra las sesiones; borrar un alumno borra en cascada.
- El alumno no recibe montos y la demora de 12 h de la rutina se aplica en el servidor.
- La clave de Anthropic queda en el servidor y los registros no guardan datos personales.
- CSP `script-src 'self'`, HSTS, `nosniff`, protección contra iframes.

### Hipótesis descartadas

- Fórmulas inyectadas en los informes Excel: los informes no incluyen entrenamientos.
- Fotos o URLs arbitrarias en un plan: se filtran por lista blanca y solo las vería su dueño.
- El service worker guarda datos de Supabase: no, van siempre por red.
- Otro alumno ve el chat o el entrenamiento en el mismo teléfono: las claves son por DNI.
- Un acento de marca con mal contraste: está cubierto por tests.

## 10. Ideas de producto

No son errores; son huecos que noté al juntar los tres informes.

- Permitir cambiar el PIN y cerrar sesión en todos los dispositivos.
- Saltar, reordenar o reemplazar un ejercicio en pleno entrenamiento.
- Un acceso fijo a "Instalar la app" en el menú.
- Tratar la falta de señal como el caso normal de un gimnasio, no como la excepción.

## 11. Lo que no se pudo verificar

- **Dispositivos reales:** todo fue emulación. Faltan teclado virtual, áreas seguras, vibración e instalación en iOS y Android.
- **Respuestas de la IA:** el asistente local no tiene clave y devolvió 503.
- **Estados sin datos de prueba:** cuota por vencer o vencida, rutina del profe real (individual o por varios días), fotos de ejercicios, guía y nota del profe, serie de descarga, link de WhatsApp.
- **Otros:** aviso de actualización de la PWA, sesión vencida, tope de 8 rutinas (solo por código), lector de pantalla real.
- **Aviso sin conexión al recargar en preview:** no apareció, pero la emulación informaba que había conexión; no es concluyente.
- **Base desplegada:** no se pudo comparar con `supabase/schema.sql` (el acceso a Supabase respondió sin permiso). Los hallazgos de base se basan en el archivo del repo.
- **Matriz:** faltan el editor (pasos 2 y 3) en desktop, los pasos de registro en desktop y el diálogo "Agregar ejercicios" fuera de 390×844 y 667×375.

## 12. Datos que quedaron en la base de prueba

- **1 entrenamiento guardado** que la app no permite borrar: "Brazos y hombros", 26/11 16:18, 19 series, unos 2.336,8 kg. Incluye series de prueba en Press Arnold (una de 0×0) y repeticiones de más en Curl alterno. Si molesta en los informes, se borra desde el SQL Editor de Supabase.
- **Ajustes:** quedaron como estaban (kg, descanso 1:30, sin edad, peso, altura ni sexo). Si el descanso original era "sin valor", puede haber quedado en 90 explícito, porque la pantalla muestra lo mismo en ambos casos.
- **Rutinas:** las `QA-` se borraron (0 de 8).
- **Asistente:** 1 mensaje a la IA, sin respuesta (503).
- **Cuenta:** 1 PIN errado seguido de ingreso correcto; no se envió ninguna activación; la sesión quedó cerrada.

No se modificó código. El único archivo nuevo en el repo es este informe.

## 13. Estado de los arreglos

Rama `fix/auditoria-alumno`, sin commit. Las secciones anteriores describen cómo estaba la app **antes** de estos cambios.

| Estado            | IDs                                                                                                                                                                                                                                                                                                                    |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Arreglado         | A-01 a A-11; M-01, M-04 a M-08, M-10 a M-13, M-15 a M-17, M-20, M-21; B-01, B-02, B-04 a B-12, B-14, B-15, B-17 a B-19, B-23, B-24, B-26, B-28                                                                                                                                                                         |
| Parcial           | M-09 (solo el foco automático), M-14 (solo cuándo se marca como vista), B-03 (la confirmación de borrar nombra la rutina; el doble punto no se encontró en el código), B-16 (falta decidir el switch), B-20 (faltan los mensajes restantes), B-21 (falta el vencimiento), B-31 (`SEGURIDAD.md` y los archivos tocados) |
| Necesita decisión | M-02, M-03, M-18, M-19, B-13, B-22, B-25, B-27, B-29, B-30                                                                                                                                                                                                                                                             |

**Base de datos (A-01, M-05, M-06 y M-20):** aplicado el 26/11/2026 en el proyecto `GymAccess` como migración `alumno_validar_guardados` (las dos funciones de guardado). Antes se ensayó en la misma base dentro de una transacción deshecha: 21 casos correctos y 0 entrenamientos históricos que la validación nueva rechazaría. El archivo pgTAP en sí sigue sin ejecutarse. **`GymAccess Produccion` no se modificó**: hay que aplicarlo ahí al publicar.

**Aparecieron durante los arreglos y se corrigieron:** la lista de "Agregar ejercicios" colapsaba a 4 px en 320×568, y quedaba un `<main>` anidado en el editor del alumno.

**Quedan, menores:** un "Atrás" de más si se sale del editor por el menú con cambios sin guardar; salir del editor por un enlace no pide confirmación.
