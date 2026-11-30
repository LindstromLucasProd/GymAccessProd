# GA-81 · Entrenamiento: superseries, orden libre, descanso editable, máximos y calculadora

> Estado: **propuesta de lógica y datos** (paso 1 de 3). Después de aprobarla vienen los mockups (paso 2) y la construcción por tareas (paso 3).

## Problema y objetivo

Hoy la app del alumno entrena la rutina como una lista fija: hace todas las series de un ejercicio y pasa al siguiente. La superserie es **solo una etiqueta**: A1 y A2 no se alternan y el descanso se toma después de cada serie. Además, no se puede volver atrás, cambiar el orden ni ajustar el descanso del momento. Los pesos solo se cambian con − y +, y la app no entiende mancuernas, porcentajes ni máximos.

El objetivo es que entrenar con la app sea más cómodo que con papel, para cualquier forma de entrenar del gimnasio: superseries, series al % del máximo, mancuernas y peso corporal. Todo se arma con módulos chicos, puros y testeados.

Se integra lo que estaba en la copia local `~/Proyects/GymStatsPersonal`, que no es un repositorio: `lib/series.ts` (vueltas), `components/NumEdit.tsx` (escribir el número) y los cambios en `session.tsx` y `Workout.tsx`. «Rutina desde foto» queda afuera: depende de un modelo local (ver «Fuera de alcance»).

## Decisiones ya tomadas (con el usuario, 27/11/2026)

| Tema                     | Decisión                                                                                                                                                                                                                                                        |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Mancuernas               | Se anota **por mancuerna**. Cada ejercicio tiene un **modo de carga**: barra, par de mancuernas, una mancuerna, máquina o peso corporal + lastre. La app muestra «2 × 15 kg · 30 total».                                                                        |
| Máximos                  | **Estimado + probado.** Se estima con cada serie (Epley) y el alumno puede cargar un máximo probado. Vale el probado más reciente, salvo que un estimado posterior lo supere. Queda el historial.                                                               |
| Series en %              | **Pirámide por ejercicio** (cada serie con sus reps y su %, más series «al fallo»). Si el ejercicio no es al %, es **AA (autoajuste)**: los kg se autocompletan con lo de la última vez. Se redondea a los discos del gimnasio. Sin máximo, se pide al empezar. |
| Aviso de fin de descanso | **Solo con la app abierta:** sonido y vibración (se apagan por separado). La pantalla queda encendida **todo el entrenamiento**, con su propio ajuste. Con el celular bloqueado no suena.                                                                       |
| Cambiar el descanso      | **Solo este descanso** (+15, −15 o elegir un tiempo). El próximo vuelve al de la rutina.                                                                                                                                                                        |
| Orden libre              | Lista de ejercicios con su estado para ir a cualquiera. Al terminar uno, la app lleva al **primer pendiente**. Se puede tocar una serie hecha para corregirla, y «Deshacer» borra la última. Una superserie se salta entera, como bloque.                       |
| Notas del alumno         | **Fija** por ejercicio («asiento en 4») y **del día** («me molestó el hombro»). El profe las ve en la ficha.                                                                                                                                                    |
| Dominadas                | El máximo es el **lastre** (sin lastre, las reps). Con lastre, el 1RM del lastre se estima **con el peso corporal**.                                                                                                                                            |
| Calculadora              | Se abre **mientras se entrena** (al lado del peso) y **desde el Inicio** del alumno.                                                                                                                                                                            |
| Discos y barras          | **Configurables por gimnasio:** el admin marca qué barras y qué discos tiene.                                                                                                                                                                                   |
| Los 5 básicos            | Se suman a la biblioteca «Peso muerto con barra» y «Press militar con barra (fuerza estricta)». Cada ejercicio puede marcarse como «cuenta para el máximo de X».                                                                                                |

## Revisión del código actual (lo que hay que arreglar antes de sumar)

1. **La lógica de entrenar vive adentro del componente React** (`session.tsx`: `completeSet`, `begin`, el cálculo del descanso). No se puede testear sin montar la app, y cada función nueva (deshacer, ir a otro ejercicio, editar una serie) la haría crecer. → Pasa a un **reducer puro** (`lib/entreno/sesion.ts`) con tests. El provider solo guarda en `localStorage`, guarda en la base y maneja los efectos (aviso y Wake Lock).
2. **Dos ideas de superserie que no se hablan.** El asistente usa `Exercise.superset` («enlazado con el siguiente»). El editor por días usa `Fila.tecnica = 'superserie' | 'circuito'`, y `ejerciciosDelDia` la pierde: al entrenar, esas filas ni siquiera aparecen enlazadas. → Un solo concepto al entrenar (`superset`), y `ejerciciosDelDia` lo completa a partir de la técnica.
3. **El historial guarda solo el nombre del ejercicio** (`{nombre, series: [[reps, kg]]}`). Los récords del asistente buscan por nombre (`alumno_series`), y con eso no se pueden seguir los máximos de forma confiable ni distinguir una mancuerna de dos. → El registro suma `ex` (id de la biblioteca), `carga` (modo) y `nota`, opcionales y compatibles hacia atrás. `alumno_series` sigue leyendo lo viejo.
4. **El ejercicio de la rutina no conoce su id de la biblioteca.** `musculoDe(nombre)` busca por nombre. → `Exercise.exId?` se completa al elegir de la biblioteca. Si falta, se busca por nombre como hoy.
5. **El aviso del descanso** es un `setTimeout` con vibración, sin sonido ni pantalla encendida, y no se puede apagar. → Módulo `lib/entreno/aviso.ts` con WebAudio, vibración y Wake Lock, según los ajustes del alumno.
6. **Re-renders:** `Workout` usa `useNow` (tick cada segundo) en toda la pantalla. → El reloj y la cuenta del descanso se aíslan en componentes chicos, así el resto (series, steppers, notas) no se redibuja cada segundo.
7. **Dos editores de rutina con modelos distintos** (`Exercise` en el asistente y `Fila` en el plan por días, con reps y carga en texto). No se resuelve en esta tarea (ver «Preguntas abiertas»), pero todo lo nuevo se escribe una vez en `lib/entreno/` y los dos editores lo usan.

## Opciones de arquitectura

### A · Núcleo puro `lib/entreno/` sobre el modelo actual (recomendada)

Módulos chicos y sin React, cada uno con su test. Las pantallas actuales los usan, sin cambiar cómo se guardan las rutinas (solo campos opcionales nuevos).

- **Datos:** campos opcionales en el JSON de las rutinas y del historial, sin migrar lo viejo. Una tabla nueva para los máximos probados, otra para las notas fijas, dos columnas en `alumno_ajustes` y la configuración de discos en `gimnasio`.
- **Seguridad:** todo por funciones `security definer` con el token del alumno, como lo que ya existe. El profe solo lee.
- **Esfuerzo:** XL en total, partido en 11 tareas de S a L que se pueden entregar de a una.
- **Pros:** compatible con todo lo guardado, testeable, entrega por partes y GymStatsPersonal se porta casi directo.
- **Contras:** los dos editores siguen existiendo un tiempo más.

### B · Unificar primero los dos editores y después sumar todo

Se lleva todo al modelo del plan por días (`Fila`) y el asistente pasa a ser un plan de un día.

- **Esfuerzo:** XL + L (la unificación sola es grande) y un riesgo alto de romper rutinas guardadas.
- **Pros:** un solo modelo para siempre.
- **Contras:** demora todo lo que el alumno pidió, y las series en % necesitarían detalle por serie en `Fila` igual.

### C · Portar GymStatsPersonal tal cual

Se copia `series.ts` con su `group` (un id por superserie) y `NumEdit`.

- **Esfuerzo:** S.
- **Contras:** `group` choca con el `superset` que ya está guardado en las rutinas, no resuelve orden libre, máximos, % ni discos, y deja la lógica adentro del componente.

**Recomendación: A.** Resuelve lo que se usa todos los días sin poner en riesgo lo guardado. La unificación de editores queda como decisión aparte (B se puede hacer después sobre el núcleo de A).

## Diseño lógico (opción A)

### Módulos (`src/lib/entreno/`, todos puros y con `*.test.ts`)

| Módulo                   | Qué hace                                                                                                                                                                                                        |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `grupos.ts`              | Superseries sobre `superset`: `rangoGrupo(exs, i)`, `etiquetas(exs)` (A1, A2…), `nombreGrupo(n)` (biserie, triserie, serie gigante), `unir` y `separar`. Reemplaza a `etiquetasSuperserie` y porta `series.ts`. |
| `sesion.ts`              | Reducer del entrenamiento (ver abajo). Es el único lugar que decide qué toca.                                                                                                                                   |
| `carga.ts`               | Modo de carga: `modoDe(ejercicio)` (de la biblioteca o a mano), `totalKg(kg, modo, pesoCorporal?)` y `textoCarga` («2 × 15 kg · 30 total», «1 mancuerna · 22,5 kg», «PC + 10 kg»).                              |
| `maximos.ts`             | `epley(kg, reps)`, `maximoVigente(probados, estimados)`, `kgDePct(max, pct)` y el caso de las dominadas (lastre y reps).                                                                                        |
| `discos.ts`              | `cargar(total, barra, config)` → discos por lado (de mayor a menor, respetando cuántos hay) y lo que no se puede cargar; `redondear(kg, barra, config)` al peso cargable más cercano; colores de los discos.    |
| `aviso.ts`               | Fin de descanso: un pitido corto (WebAudio), vibración y Wake Lock, según los ajustes. Es el único módulo con efectos (en un hook chico, `useAvisoDescanso`).                                                   |
| `components/NumEdit.tsx` | Tocar el número para escribirlo (de GymStatsPersonal). Lo usan entrenar, los editores y la calculadora.                                                                                                         |

### Reducer de la sesión

```ts
type Serie = { reps: number; kg: number; t: number }; // t = cuándo se hizo (para «Deshacer» la última)
type Estado = {
  v: 2; // versión: las sesiones guardadas por la app vieja se convierten al abrir
  routineId: string;
  title: string;
  exercises: Exercise[];
  hechas: Serie[][]; // por ejercicio
  actual: { ex: number; reps: number; kg: number };
  descanso: { fin: number; dur: number } | null;
  notasDia: Record<number, string>;
  start: number;
  finished?: Finished;
};
type Accion =
  | { t: 'completar' }
  | { t: 'deshacer' }
  | { t: 'editarSerie'; ex: number; k: number; reps?: number; kg?: number }
  | { t: 'irA'; ex: number } // en una superserie va al bloque (primer ejercicio con series pendientes)
  | { t: 'ajustar'; reps?: number; kg?: number }
  | { t: 'descanso'; delta?: number; fijar?: number }
  | { t: 'saltarDescanso' }
  | { t: 'nota'; ex: number; texto: string }
  | { t: 'terminar' };
```

**Qué toca después de completar una serie (`siguiente`):**

1. **Dentro de una superserie:** el próximo ejercicio del bloque que tenga series pendientes, **sin descanso**.
2. **Al cerrar la vuelta** (no queda nadie del bloque después del actual): vuelve al primero del bloque con pendientes, **con descanso**. El descanso es el del último ejercicio del bloque.
3. **Bloque o ejercicio terminado:** va al **primer pendiente desde arriba**, con descanso. Así, si hiciste el 3 antes que el 2, la app te devuelve al 2.
4. **No queda nada:** termina la rutina.

**Peso con que arranca cada serie:** con series divididas o en %, el objetivo de esa serie. Si no, lo último que hiciste en ese ejercicio en esta sesión (lo que ya hace GymStatsPersonal).

**Deshacer:** saca la serie con la `t` más reciente, vuelve a ese ejercicio con esos valores y cancela el descanso.
**Editar una serie hecha:** cambia reps y kg sin mover dónde estás.
**Descanso:** `delta` ±15 s y `fijar` (1:00, 1:30, 2:00, 3:00 u otro). Solo cambia el descanso en curso; el próximo usa el de la rutina. Nunca queda en menos de 0 ni en más de 10 min.

### Modo de carga

`type ModoCarga = 'barra' | 'par' | 'una' | 'maquina' | 'corporal'`

- Se toma del equipo de la biblioteca: Barra → `barra`, Mancuernas → `par`, Máquina y Polea → `maquina`, Peso corporal → `corporal`. El ejercicio puede cambiarlo a mano (`Exercise.carga`), por ejemplo «Remo a un brazo» → `una`.
- Se anota siempre lo que se toca: el peso de **una** mancuerna, el lastre o lo que marca la máquina.
- **Volumen** = `totalKg`: el par cuenta × 2 y el peso corporal suma el peso del alumno si lo cargó (si no, solo el lastre).
- Ejemplos de texto: «2 × 15 kg · 30 total», «1 mancuerna · 22,5 kg (por brazo)», «PC + 10 kg», «Máquina · 60».

### Máximos

- **Levantamientos con seguimiento:** `sentadilla`, `peso_muerto`, `banca`, `dominadas` y `press_militar`. En la biblioteca, `Ejercicio.maximo?: Levantamiento` marca qué ejercicios cuentan para cada uno, así una variante se suma con una línea.
- **Estimado:** Epley, `kg × (1 + reps / 30)`, solo con series de 1 a 12 reps (más reps no sirven para estimar). Lo calcula la base sobre el historial, como `alumno_records`; no se guarda aparte.
- **Probado:** el alumno lo carga (kg, reps = 1 y fecha) en «Mis máximos». Queda en una tabla, con historial.
- **Vigente:** el probado más reciente, salvo que un estimado posterior sea mayor. Se muestra de dónde sale («probado el 12/11» o «estimado: 100 × 5 el 20/11»).
- **Dominadas:** sin lastre, el máximo son las **reps** (sin %). Con lastre, el máximo es el **1RM del lastre**, estimado con el peso corporal: `(PC + lastre) × (1 + reps/30) − PC`. Ej.: 80 kg de PC y 20 × 5 → 36,7 kg de lastre. Sin el peso corporal cargado, se pide una vez. Los % de dominadas se aplican sobre el total (PC + lastre), y lo que se muestra es el lastre que hay que colgarse.

### Cómo se prescribe la carga de cada ejercicio

Cada ejercicio tiene un **modo de prescripción** (`Exercise.prescripcion`), que elige quien arma la rutina:

| Modo                       | Qué define el profe                                                                       | Qué ve el alumno al entrenar                                                                                                                                                     |
| -------------------------- | ----------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `kg` (como hoy)            | reps y kg de cada serie                                                                   | Esos kg.                                                                                                                                                                         |
| `pct` · **% del máximo**   | reps y % de **cada serie**: la pirámide es propia de cada ejercicio, sin plantilla global | Los kg calculados con su máximo: «4 × 60 % · 60 kg».                                                                                                                             |
| `aa` · **Autoajuste (AA)** | solo reps (sin kg)                                                                        | Los kg se **autocompletan** con lo que usó la última vez en ese ejercicio y en esa serie. Sin historial, arranca en 0 y ajusta. No hay ningún cartel: el número ya viene puesto. |

- **Al fallo:** cualquier serie puede marcarse `fallo` («70 % al fallo», «AA al fallo»). Las reps objetivo se muestran como «al fallo» y el contador arranca con las reps de la última vez (o 10).
- Ejemplo real: press de banca en `pct` con 5@50, 5@55, 4@65, 3@75, 2@80, 1@85 y 1@70 al fallo.
- `SetTarget` queda como `{ reps, kg, pct?, fallo?, tipo? }`. En `pct` los kg se calculan; en `aa` se ignoran.
- **Máximo que usa `pct`:** el del levantamiento del ejercicio (`maximo` de la biblioteca), o el que elija el profe si el ejercicio no tiene uno.
- **Si falta el máximo:** al empezar la rutina se pide una vez («Escribilo» o «No sé»). Con «No sé», esas series se comportan como AA.
- **kg = redondear(máximo × pct / 100)** al peso que se puede cargar con la barra del ejercicio y los discos del gimnasio.
- **De dónde sale «la última vez» (AA):** de la última sesión registrada con ese ejercicio (por `ex`, o por nombre en lo viejo), serie por serie. Si hoy hay más series que la última vez, se repite la última. La app ya trae el historial del alumno; si no alcanza, se suma una función `alumno_ultimas_series(token)`.
- **Editor:** un único **editor de series** (componente compartido) con el selector kg / % / AA arriba. Cada fila es una serie (reps, kg o %, al fallo) y se puede sumar, quitar o duplicar la anterior subiendo un 5 %. Lo usan el asistente de un día, la rutina propia del alumno y, si se aprueba, el plan por días (ver pregunta abierta 3).

### Discos y barras (configuración del gimnasio)

```ts
type ConfigDiscos = {
  barras: number[]; // ej. [20, 15]; la «barra hueca» (0 kg) siempre está
  discos: { kg: number; pares: number | null }[]; // pares disponibles (null = sin límite)
};
```

- Por defecto: barras de 25, 20 y 15, más la hueca, y discos de 25, 20, 15, 10, 5, 2,5 y 1,25, sin límite.
- **Colores:** 25 rojo · 20 azul · 15 amarillo · 10 verde · 5 blanco-gris · **2,5 negro con borde claro** (elección propia: se distingue en los dos temas y es el estándar de muchos discos chicos) · 1,25 cromado.
- `cargar(total, barra)`: por lado = (total − barra) / 2, y se llena de mayor a menor sin pasarse de los pares disponibles. Lo que no se puede cargar se informa («faltan 1,25 kg por lado»).
- Se guarda en `gimnasio` (columna `discos jsonb`) y lo edita solo el admin.

### Calculadora (popup)

Tiene tres pestañas, y todas usan `NumEdit`:

1. **Discos:** peso total y barra (hueca, 15, 20 o 25) → gráfico de la barra con los discos de cada lado y la lista «por lado: 20 + 10 + 2,5».
2. **% del máximo:** levantamiento (o máximo a mano) y % → kg redondeados, con una tabla rápida de 50 a 95 %.
3. **1RM:** kg × reps → 1RM estimado y la tabla de reps al 60–95 %, con un botón «Guardar como máximo probado» (si reps = 1).

Al abrirla mientras se entrena, viene con el peso actual y la barra del ejercicio cargados.

### Notas del alumno

- **Fija:** una por ejercicio (por `exId` o por nombre si es un ejercicio libre), no por rutina: «asiento en 4» sirve en cualquier rutina que tenga esa máquina. Se ve siempre al entrenar ese ejercicio.
- **Del día:** va con la serie en el registro del entrenamiento (`items[].nota`).
- El profe las lee en la ficha del alumno (historial y notas fijas). No las edita.

### Ajustes del alumno

`alumno_ajustes` suma `sonido`, `vibracion` y `pantalla` (boolean, default true). Con `pantalla`, la pantalla queda encendida durante **todo** el entrenamiento (Wake Lock), no solo en el descanso. Los tres se apagan por separado.

## Cambios en la base (todo idempotente en `schema.sql`, con pgTAP)

| Cambio                                | Detalle                                                                                                                                                                                                                 |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `alumno_ajustes`                      | `+ sonido`, `+ vibracion`, `+ pantalla` (boolean not null default true).                                                                                                                                                |
| `gimnasio`                            | `+ discos jsonb` (null = valores por defecto). La escribe solo el admin (función con `es_admin()`).                                                                                                                     |
| `alumno_maximos` (nueva)              | `id uuid`, `dni`, `levantamiento text check (in 5)`, `kg numeric check (0..1000)`, `reps int check (1..30)`, `fecha date`, `creado timestamptz`. Sin acceso directo: se usa por funciones. Máximo 200 filas por alumno. |
| `alumno_notas_ejercicio` (nueva)      | `dni`, `clave text` (exId o `libre:<nombre>`), `nota text check (largo <= 300)`, primary key `(dni, clave)`.                                                                                                            |
| Funciones del alumno (token)          | `alumno_maximos(token)` (vigentes + historial), `alumno_guardar_maximo`, `alumno_borrar_maximo`, `alumno_guardar_nota` y `alumno_notas`.                                                                                |
| Funciones del personal                | Lectura de máximos y notas de un alumno para la ficha (`es_personal()`).                                                                                                                                                |
| `entrenamientos.ejercicios`           | Sin cambio de columna. Cada item suma `ex`, `carga` y `nota`, opcionales. `alumno_series` suma la columna `ex` (null en lo viejo).                                                                                      |
| Rutinas (`rutinas`, `rutinas_alumno`) | Sin cambio de columna: `Exercise.exId`, `Exercise.carga`, `Exercise.prescripcion`, `SetTarget.pct` y `SetTarget.fallo` van en el JSON. La validación de las funciones de guardado acepta los campos nuevos.             |

Nada se migra: lo viejo sigue funcionando igual, y lo nuevo aparece en cuanto se edita o se registra.

## Fuera de alcance (por ahora)

- **Aviso con el celular bloqueado** (push del servidor): se decidió no hacerlo ahora. Queda anotado como posible tarea futura.
- **Rutina desde foto** (GymStatsPersonal): usa un modelo de visión local en Ollama. Para producción habría que pasarlo a `/api` con un modelo en la nube. Es una tarea aparte si se quiere.
- **Unificar los dos editores** (opción B).
- **Biblioteca de ejercicios en una tabla** (GA-53): mientras tanto, la marca `maximo` vive en `biblioteca.ts`.

## Preguntas abiertas

Respondidas el 27/11/2026: las dominadas se estiman con el peso corporal; la pirámide de % es por ejercicio (y suma el modo AA y «al fallo»); la pantalla queda encendida todo el entrenamiento, con un ajuste propio; un ejercicio salteado se retoma desde arriba; las rutinas propias siguen en 8.

Queda una:

3. **Plan por días y series detalladas.** El profe tiene dos editores. El **asistente de un día** ya tiene una lista de series por ejercicio, así que la pirámide entra sola. El **plan por días y bloques** (el de Entrada en calor, Principal, Accesorios…) guarda cada ejercicio como una sola fila: «4 series · reps 6–8 · carga RIR 2», todas iguales. Para armar ahí una pirámide al % o en AA, esa fila tiene que pasar a tener su lista de series. **Recomendación: sí**, usando el mismo editor de series del asistente. Los mockups lo muestran así.

## Mockups (paso 2)

Clickeables, en `docs/propuestas/GA-81/` (abrir `index.html`; con `pnpm dev` quedan en `/docs/propuestas/GA-81/`). Usan los tokens de `DESIGN.md` y una maqueta de la lógica de `lib/entreno/` (`core.js`).

| Mockup                          | Qué muestra                                                                                                                                                                               |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tablero.html` · **Entrenar A** | La serie actual manda: chips de series (tocar una hecha la corrige), reps y kg tocables, modo de carga con su texto («Barra de 20 · 22,5 por lado»), notas, Deshacer y «qué sigue».       |
| `vuelta.html` · **Entrenar B**  | La planilla vueltas × ejercicios: en una superserie se ven A1 y A2 lado a lado; en un ejercicio solo, la lista de series con su objetivo.                                                 |
| Descanso (en A y B)             | **Pantalla completa** (cuenta gigante, −15/+15, 1:00 · 1:30 · 2:00 · 3:00, qué sigue con los discos a cargar) o **barra arriba**. Se cambia desde los controles del mockup.               |
| Ejercicios (en A y B)           | Lista con su estado (hecho, a medias, pendiente) y la superserie agrupada, para ir a cualquiera.                                                                                          |
| ⋯ (en A y B)                    | Sonido, vibración y pantalla encendida, más «Probar el aviso».                                                                                                                            |
| `editor.html`                   | Editor de series compartido: cómo se carga (5 modos y la barra), kg fijos / % del máximo / autoajuste, series al fallo, el ejemplo en kg, unir en superserie, descanso por vuelta y nota. |
| `maximos.html`                  | Los 5 básicos con su máximo vigente (probado o estimado), evolución, historial y «Cargar un máximo probado».                                                                              |
| Calculadora (en todos)          | Discos con el gráfico de la barra y sus colores, % del máximo (dominadas: lastre a colgar) y 1RM con su tabla.                                                                            |

**Dirección visual:** modo Operate sobre `DESIGN.md`, sin cambios en el sistema. **Excepción:** los colores de los discos (rojo, azul, amarillo, verde, blanco, negro y cromado) viven solo dentro del gráfico de la barra y de las fichas de discos, porque son la convención del gimnasio y no estados. La superserie usa el violeta de la técnica que ya existe en el editor (`--sup`).

**Decidido (27/11/2026):** entrenar con la **variante A (Tablero)**, y la **planilla de vueltas de B cuando el ejercicio está en una superserie** (`entrenar.html`). Falta elegir el descanso: pantalla completa o barra.

**Editor de rutina en PC (entrenador)** — `editor-pc.html`. Es la vista que más se usa para armar rutinas. Mantiene la estructura actual del panel (barra lateral, pasos Datos · Ejercicios · Revisar, barra fija abajo) y cambia la tarjeta de cada ejercicio:

- Arriba: **carga** (5 íconos y la barra), **peso** (kg fijos, % del máximo o autoajuste) y **máximo de** (si es %).
- **Tabla de series** con inputs reales: tipo (normal, calentamiento o descarga, tocando), reps, kg o %, fallo y **«lo que ve el alumno»** al lado (ej. «65 kg con máx. de 100», «2 × 22,5 · 45 kg en total»). Con ↑ y ↓ suma o resta (1 rep, 2,5 kg, 5 %); Enter baja a la serie siguiente.
- Botones para sumar serie, calentamiento, descarga y «Siguiente +5 %».
- **Descanso y nota a la vista** (hoy están escondidos detrás de un link). En una superserie, el primero dice «sin descanso: sigue A2» y el último, «descanso al cerrar la vuelta».
- **Unir en superserie** entre tarjetas, con las etiquetas A1 y A2.
- **Panel lateral fijo:** resumen (minutos, ejercicios, series), «así lo ve el alumno» con un máximo de prueba y los chequeos antes de publicar.
- El editor del celular (`editor.html`) es el mismo componente, apilado.

## Ajustes del 27/11/2026 (después de ver los mockups)

**Las rutinas se arman siempre para todos.**

- **Plan semanal / rutina para todos:** el editor muestra **solo los %**. No hay «máximo de ejemplo» ni kg calculados, porque cada alumno tiene el suyo (quien recién empieza tiene un máximo mucho más chico que quien entrena hace años). Cada alumno carga su máximo; si no lo tiene, se le pide al empezar.
- **Rutinas personalizadas (para un alumno puntual):** quedan para más adelante; su lógica se define aparte (GA-10). Por ahora toda rutina se arma para todos.
- El selector «Máximo de» solo aparece si el ejercicio no tiene un levantamiento asignado en la biblioteca.

**Editor:** los ejercicios se **arrastran** para cambiar el orden (con el dedo o el mouse, desde el ícono de agarre; con el teclado, ↑ y ↓ sobre el mismo ícono). Al agarrar uno, la lista se compacta a una línea por ejercicio, la tarjeta sigue al puntero, en su lugar queda un hueco y las demás se corren con animación; cerca del borde la página se desplaza sola. Cada tarjeta se puede **colapsar** a una línea («Barra · % del máximo · 8 series · 5@50% 5@55%…»), y hay **«Colapsar todo»** para leer la rutina entera de un vistazo.

**Descanso:**

- Están los dos modos y el alumno elige en ⋯ (por defecto: pantalla completa).
- En pantalla completa hay un botón para **achicarlo a la barra** y seguir usando la app: cambiar el peso, abrir la lista o la calculadora. Desde la barra se puede volver a la pantalla completa.
- La barra **queda arriba de todo**, también sobre la calculadora y las hojas.
- **Mientras dura el descanso no se puede marcar la serie como lista:** el botón muestra «Descansando · 1:23». Para seguir antes, «Saltar descanso». El reducer también lo bloquea.

**Modalidades de entrenamiento (programado, sin pantalla por ahora — a confirmar).**
Hay gimnasios con un entrenamiento para mujeres y otro para hombres. En vez de atarlo al sexo, cada alumno **elige su modalidad**, sea hombre o mujer.

- **Configuración por gimnasio** (`gimnasio.modalidades`): `{ activo: false, nombres: [A, B] }`. Apagado: una sola rutina para todos (como hoy). Prendido: el plan semanal arma dos sesiones por día.
- **Nombres:** los elige cada gimnasio. Sugerencias que no hablan de género: «Enfoque superior» / «Enfoque inferior», «Torso y brazos» / «Glúteos y piernas», «Fuerza» / «Tonificación».
- **Datos:** `alumno_ajustes.modalidad` (`'a' | 'b' | null`). El plan semanal ya arma sesiones por género (`modo 'genero'`, huecos `h`/`m`, `generoDe(sexo)`): eso pasa a `modo 'modalidad'` con huecos `a`/`b` y lee la modalidad elegida, no el sexo. Quien no eligió recibe la sesión de «todos». Las semanas guardadas se migran al leerlas (`h` → `a`, `m` → `b`).
- Se cruza con GA-06, GA-07 y GA-64 (distinción por género), que conviene redefinir con esta idea.

## Tareas que salen de la opción A

| #   | Tarea                                                                           | Prioridad | Esfuerzo | Depende de | Criterio de aceptación                                                                                                                                              |
| --- | ------------------------------------------------------------------------------- | --------- | -------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| T1  | Núcleo de la sesión: reducer puro + superseries por vueltas                     | P1        | M        | —          | Con A1, A2 de 3 series se hace A1, A2, descanso ×3, y el descanso es el de A2. Las sesiones guardadas por la app vieja siguen. Tests del reducer.                   |
| T2  | Orden libre, deshacer y editar una serie hecha                                  | P1        | M        | T1         | Voy del 1 al 3 y al terminar vuelvo al 2. Deshacer borra la última. Corrijo los kg de una serie hecha.                                                              |
| T3  | Descanso editable y aviso (sonido, vibración, pantalla encendida)               | P1        | M        | T1         | +15, −15 y 3:00 cambian solo el descanso en curso. Suena y vibra con la app abierta. Se apaga desde Ajustes.                                                        |
| T4  | NumEdit: escribir reps y kg tocando el número                                   | P1        | S        | —          | En entrenar y en los dos editores, toco el número, escribo 42,5 y queda.                                                                                            |
| T5  | Modo de carga (barra, par, una, máquina, corporal)                              | P1        | M        | T1         | Press con mancuernas muestra «2 × 15 · 30 total» y el volumen suma 30. Remo a un brazo se marca «una».                                                              |
| T6  | Notas del alumno (fija y del día), visibles para el profe                       | P2        | M        | T1         | Escribo «asiento en 4», la veo la próxima vez y el profe la ve en la ficha.                                                                                         |
| T7  | Máximos de los 5 básicos: probado + estimado + historial                        | P1        | L        | —          | Cargo 100 kg probado en banca y después hago 95 × 3: el vigente pasa a 104,5 «estimado». Veo el gráfico.                                                            |
| T8  | Discos y barras del gimnasio (config admin + `lib/entreno/discos`)              | P2        | M        | —          | El admin saca los discos de 25 y la calculadora no los usa.                                                                                                         |
| T9  | Calculadora: discos con gráfico, % y 1RM                                        | P1        | M        | T7, T8     | Desde entrenar abre con el peso actual. 87,5 en barra de 20 → por lado 25 + 5 + 2,5 + 1,25, en sus colores.                                                         |
| T10 | Prescripción por ejercicio: kg, % del máximo (pirámide) o AA, y series al fallo | P1        | L        | T7, T8     | Armo banca 5@50 … 1@85 + 1@70 al fallo; con máximo 100 veo 50 … 85 y 70 kg. Un ejercicio AA arranca con los kg de la última vez. Sin máximo, me lo pide al empezar. |
| T11 | Plan por días: superserie y circuito enlazan al entrenar                        | P1        | S        | T1         | Una rutina por días con superserie se entrena por vueltas.                                                                                                          |
| T13 | Editor: arrastrar para ordenar y colapsar ejercicios (PC y celular)             | P1        | S        | —          | Arrastro el 5 al primer lugar; «Colapsar todo» deja una línea por ejercicio; con ↑/↓ en el agarre también se mueve.                                                 |
| T14 | Modalidades por gimnasio (datos y lógica, sin pantalla)                         | P3        | M        | —          | Con la configuración apagada nada cambia; prendida, el plan semanal arma dos sesiones y cada alumno recibe la de su modalidad. Tests de la lógica.                  |
| T12 | Plan por días: series detalladas por fila con el editor de series compartido    | P2        | M        | T10        | En el plan por días armo una pirámide al % en una fila de Principal y el alumno la entrena igual que en el asistente.                                               |

**Orden sugerido:** T1 → (T2, T3, T4 en paralelo) → T5 → T7 → T8 → T9 → T10 → T12 → T6 → T11.
