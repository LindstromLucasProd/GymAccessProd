---
name: GymAccess
description: Gestión de gimnasio para recepción, entrenadores y alumnos; negro y amarillo, se lee como un tablero de pista.
colors:
  amarillo-marcador: '#ffc700'
  tinta: '#0b0b0b'
  lienzo: '#000000'
  fondo: '#0a0a0a'
  superficie-1: '#141414'
  superficie-2: '#1d1d1d'
  superficie-3: '#2a2a2a'
  texto: '#f4f4f4'
  texto-2: '#8c8c8c'
  texto-3: '#858585'
  verde-al-dia: '#2fd26b'
  rojo-vencido: '#e5261c'
  rojo-vencido-texto: '#ff5a4f'
  claro-fondo: '#f6f6f3'
  claro-superficie-1: '#ffffff'
  claro-superficie-2: '#efeeea'
  claro-superficie-3: '#e2e1dc'
  claro-texto: '#111111'
  claro-texto-2: '#6b6b67'
  claro-texto-3: '#6c6c68'
  claro-amarillo-texto: '#8a6500'
typography:
  display:
    fontFamily: 'Barlow Condensed, Barlow, sans-serif'
    fontSize: '40px'
    fontWeight: 700
    lineHeight: 0.95
    letterSpacing: '-0.01em'
    fontFeature: 'tnum'
  headline:
    fontFamily: 'Barlow, system-ui, sans-serif'
    fontSize: 'clamp(24px, 2.4vw, 30px)'
    fontWeight: 700
    lineHeight: 1.15
    letterSpacing: '-0.02em'
  title:
    fontFamily: 'Barlow, system-ui, sans-serif'
    fontSize: '15px'
    fontWeight: 600
    lineHeight: 1.3
  body:
    fontFamily: 'Barlow, system-ui, sans-serif'
    fontSize: '16px'
    fontWeight: 500
    lineHeight: 1.4
  label:
    fontFamily: 'Barlow, system-ui, sans-serif'
    fontSize: '13px'
    fontWeight: 600
    lineHeight: 1.3
rounded:
  sm: '10px'
  control: '12px'
  md: '14px'
  lg: '20px'
  pill: '999px'
spacing:
  xs: '4px'
  sm: '8px'
  md: '14px'
  lg: '20px'
  page: 'clamp(16px, 2.5vw, 36px)'
components:
  button-primary:
    backgroundColor: '{colors.amarillo-marcador}'
    textColor: '{colors.tinta}'
    rounded: '{rounded.control}'
    padding: '0 16px'
    height: '44px'
  button-secondary:
    backgroundColor: '{colors.superficie-2}'
    textColor: '{colors.texto}'
    rounded: '{rounded.control}'
    padding: '0 16px'
    height: '44px'
  button-secondary-hover:
    backgroundColor: '{colors.superficie-3}'
  button-ghost:
    textColor: '{colors.texto-2}'
    rounded: '{rounded.control}'
    padding: '0 16px'
    height: '44px'
  input:
    backgroundColor: '{colors.superficie-2}'
    textColor: '{colors.texto}'
    rounded: '{rounded.md}'
    padding: '0 16px'
    height: '52px'
  card:
    backgroundColor: '{colors.superficie-1}'
    rounded: '{rounded.lg}'
    padding: '20px'
  chip:
    textColor: '{colors.texto-2}'
    rounded: '{rounded.pill}'
    padding: '0 14px'
    height: '40px'
  chip-active:
    backgroundColor: '{colors.superficie-2}'
    textColor: '{colors.texto}'
  nav-item-active:
    backgroundColor: '{colors.superficie-1}'
    textColor: '{colors.texto}'
    rounded: '{rounded.md}'
    width: '68px'
---

# Design System: GymAccess

## Overview

**Creative North Star: "El Tablero de Pista"**

GymAccess se lee como el marcador de un estadio o un cronómetro de pista: fondo negro, números grandes que se entienden de un vistazo y el amarillo solo donde hay algo que mirar. Recepción lo usa con gente esperando en el mostrador, el entrenador entre una serie y otra, el alumno con el teléfono en una mano. Por eso la pantalla tiene que responder en un segundo: ¿está al día?, ¿cuánto entró hoy?, ¿qué me toca ahora?

Es un SaaS bien diseñado, no una plantilla. La calidad está en la contención: pocas superficies, tipografía liviana, cifras en Barlow Condensed y nada de adorno. Los componentes son refinados y contenidos: el detalle vive en el espaciado, el peso tipográfico y el contraste entre superficies, no en sombras, bordes ni efectos.

Rechazos confirmados: la plantilla SaaS genérica (gradientes violeta, tarjetas con borde y sombra suave, ilustraciones 3D, emojis de adorno), la app fitness ruidosa (neón, fotos de gente transpirando, mayúsculas que gritan), el panel de admin viejo (tablas grises con bordes, look Bootstrap, iconos multicolor) y el glassmorphism (transparencias con blur y brillos).

**Key Characteristics:**

- Oscuro por defecto, tema claro completo como alternativa.
- Un solo acento: Amarillo Marcador.
- Jerarquía por capas de superficie, sin bordes ni divisores.
- Cifras grandes y tabulares en Barlow Condensed.
- Pensado para el dedo: controles de 44–52 px.

## Colors

Negro escalonado con un único acento amarillo; verde y rojo solo para estados.

### Primary

- **Amarillo Marcador** (#ffc700): la acción principal de cada pantalla, el icono de la sección activa, el foco del teclado y los datos que hay que ver primero. En tema claro, el texto amarillo pasa a **Ocre Marcador** (#8a6500) para mantener contraste; los fondos amarillos quedan iguales.
- **Tinta** (#0b0b0b): texto sobre amarillo. Nunca blanco sobre amarillo.

### Neutral

- **Lienzo** (#000000): detrás de todo, visible en los bordes del teléfono y en pantallas anchas.
- **Fondo** (#0a0a0a): fondo de página.
- **Superficie 1** (#141414): tarjetas y paneles.
- **Superficie 2** (#1d1d1d): controles dentro de una tarjeta (inputs, botones secundarios, chip activo).
- **Superficie 3** (#2a2a2a): hover de controles y contornos internos de foco.
- **Texto** (#f4f4f4), **Texto 2** (#8c8c8c) para etiquetas y títulos de tarjeta, **Texto 3** (#858585) para notas, placeholders e iconos inactivos.
- Tema claro: Fondo #f6f6f3, Superficie 1 #ffffff, Superficie 2 #efeeea, Superficie 3 #e2e1dc, Texto #111111, Texto 2 #6b6b67, Texto 3 #6c6c68.

### Estados

- **Verde Al Día** (#2fd26b; texto en claro #13803d): cuota vigente, ingreso permitido, éxito. Fondo suave al 14 %.
- **Rojo Vencido** (#e5261c; texto #ff5a4f, en claro #c21a11): cuota vencida, ingreso rechazado, errores. Fondo suave al 18 %.
- **Por vencer** usa el amarillo en versión suave (14 %, en claro 28 %) con texto amarillo.

### Named Rules

**The Solo Donde Informa Rule.** El amarillo marca lo que hay que mirar o tocar: la acción principal, la sección activa, el foco, la cifra clave. Nunca es fondo de secciones, borde decorativo ni adorno.

**The Estados Con Significado Rule.** Verde y rojo significan «al día» y «vencido/error». No se usan para decorar ni para categorías.

### Acento configurable

El dueño puede cambiar el amarillo desde Configuración → Marca. Sin marca guardada la app queda igual que siempre. El código deriva, para cada tema, los tonos que la interfaz necesita (`src/lib/acento.ts`), de modo que el contraste AA no dependa de que la persona elija bien:

- **`--y`** (relleno de botones, fichas y puntos): el color elegido. Solo si casi no se distingue del fondo (menos de 1,25:1, por ejemplo un negro en tema oscuro) se aclara u oscurece hasta 3:1.
- **`--yOn`** (texto o glifo sobre el relleno): Tinta, negro o blanco, el primero que llega a 4,5:1. Nunca va `var(--ink)` fijo sobre `--y`.
- **`--yTx`** (el acento como texto): mismo tono y croma con la luminosidad movida hasta 4,5:1 contra las superficies del tema. **`--yTxInk`** es lo mismo sobre Tinta, para el texto amarillo que va dentro de una pieza siempre oscura.
- **`--yLinea`** (el acento como indicador no textual: foco, selección, arrastre, barras y puntos de los gráficos): 3:1 contra el fondo y la superficie 1 (WCAG 1.4.11). El foco del teclado usa este tono en oscuro.

`var(--y)` solo queda en rellenos con texto encima y en adornos. Un test (`acento.inventario.test.ts`) recorre `src/` y falla si aparece un `var(--y)` o un amarillo literal sin clasificar. Los colores parecidos al rojo, verde o naranja de estado se avisan al elegirlos, no se bloquean. En tema claro con el amarillo de siempre, el texto, los indicadores y los gráficos pasan a Ocre Marcador (#8a6500), que sí llega a AA.

## Typography

**Display Font:** Barlow Condensed (con Barlow, sans-serif)
**Body Font:** Barlow (con system-ui, sans-serif)

**Character:** Barlow Condensed pone las cifras del tablero, compactas y con números tabulares; Barlow en pesos 500–700 lleva todo lo demás, cálido y muy legible en pantallas chicas.

### Hierarchy

- **Display** (700, 40px en paneles, hasta 44px en la ficha; line-height 0.95, números tabulares): cifras protagonistas (alumnos activos, recaudación, días para vencer). Solo números y palabras muy cortas.
- **Headline** (700, clamp(24px, 2.4vw, 30px), 1.15, -0.02em): título de cada página.
- **Title** (600, 15px, Texto 2): título de tarjeta; discreto, deja hablar al contenido.
- **Body** (500, 15–16px, 1.4): textos, filas, botones (600). Inputs a 16px para que iOS no haga zoom.
- **Label** (600, 13px, Texto 2): etiquetas de campos y metadatos. Notas a 11–12px en Texto 3.

### Named Rules

**The Cifra Manda Rule.** Si una tarjeta tiene un número importante, ese número es lo más grande de la tarjeta y va en Barlow Condensed tabular; el título queda chico y gris.

## Layout

Administración: barra lateral de 88 px con iconos y etiqueta abajo en escritorio (desde 761 px); en celular, barra superior y barra inferior. El contenido usa todo el ancho del monitor (tope 2400 px) con margen fluido clamp(16px, 2.5vw, 36px) y 20 px entre bloques. Las grillas de tarjetas pasan a una columna por debajo de 760 px y reacomodan columnas en 1100 y 1240 px. App del alumno: una columna pensada para el teléfono, con las áreas seguras del iPhone (variables --sat, --sab, --sal, --sar) siempre respetadas. Densidad media: 14 px entre elementos dentro de una tarjeta, 8 px entre controles.

## Elevation & Depth

Plana por capas. La profundidad se arma con superficies escalonadas (Fondo → Superficie 1 → Superficie 2 → Superficie 3), cada una un poco más clara en tema oscuro. Las sombras existen solo para lo que flota sobre la página: modales, menús y avisos.

### Shadow Vocabulary

- **Modal** (`box-shadow: 0 24px 60px rgba(0, 0, 0, 0.35)`): diálogos.
- **Flotante** (`box-shadow: 0 12px 32px rgba(0, 0, 0, 0.3)`): menús desplegables y toasts.
- **Foco interno** (`box-shadow: inset 0 0 0 1.5px var(--tx3)`): input con foco; no es elevación.

### Named Rules

**The Sin Bordes Rule.** Nada de bordes ni divisores para separar secciones: se separan por contraste de superficie y espacio. Un contorno de 1 px solo aparece como estado (hover con mouse, selección).

## Shapes

Esquinas suaves y consistentes: 10 px en elementos chicos, 12 px en botones y controles, 14 px en inputs e items de navegación, 20 px en tarjetas y paneles, píldora completa en chips y filtros. Puntos de estado circulares. Sin formas angulosas ni recortes decorativos.

## Components

### Buttons

Refinados y contenidos: alto 44 px, padding 0 16px, radio 12 px, Barlow 600 a 15 px, transición de 0.15 s.

- **Principal:** Amarillo Marcador con Tinta, peso 700. Hover: brillo +8 %. Uno por pantalla o por formulario.
- **Secundario:** Superficie 2 con Texto; hover Superficie 3.
- **Fantasma:** sin fondo, Texto 2; hover Superficie 2 y Texto.
- **Foco:** contorno de 2 px Amarillo Marcador con 2 px de separación. En tema claro el contorno pasa a Texto (token `--foco`), porque el amarillo sobre blanco no llega a 3:1 (WCAG 1.4.11).

### Chips

- **Style:** píldora de 40 px, sin fondo, Texto 2; puede llevar un número en Barlow Condensed.
- **State:** hover Superficie 1; activo Superficie 2 con Texto. Se usan como filtros, con scroll horizontal sin barra.

### Cards / Containers

- **Corner Style:** 20 px.
- **Background:** Superficie 1 sobre Fondo.
- **Shadow Strategy:** ninguna (ver Elevation & Depth).
- **Border:** ninguno.
- **Internal Padding:** 20 px (paneles compactos 16px 18px), 14 px entre elementos. Las listas dentro de una tarjeta no suman otra superficie.

### Inputs / Fields

- **Style:** alto 52 px, Superficie 2, sin borde, radio 14 px, texto 16 px peso 500; etiqueta arriba en Label.
- **Focus:** contorno interno de 1.5 px en Texto 3.
- **Error:** caja Rojo Vencido suave con texto rojo en peso 700 debajo del formulario, con `role="alert"`.
- **Selección:** grillas de opciones de 52 px en Superficie 2 en vez de selects cuando hay pocas opciones.

### Navigation

- **Escritorio:** columna de 88 px, items de 68 px con icono de 22 px (trazo 1.8) y etiqueta de 11 px. Reposo en Texto 3; hover Texto; activo con fondo Superficie 1, texto en peso 600 y solo el icono en Amarillo Marcador.
- **Celular:** barra superior con la marca y barra inferior con las secciones, respetando el área segura.

### Indicador de estado

Punto circular con fondo suave y glifo del color del estado (al día, vencido, por vencer). Es la forma estándar de mostrar el estado de un alumno en listas y en la puerta.

## Do's and Don'ts

### Do:

- **Do** usar Amarillo Marcador (#ffc700) solo en la acción principal, la sección activa, el foco y la cifra clave.
- **Do** separar secciones con superficies (Fondo → Superficie 1 → Superficie 2), nunca con líneas.
- **Do** mostrar cifras en Barlow Condensed 700 con números tabulares.
- **Do** diseñar cada pantalla en tema oscuro y claro, en celular (375 px) y escritorio.
- **Do** mantener controles de 44 px o más e inputs de 16 px.
- **Do** respetar «reducir movimiento»: la aparición escalonada (sube 12 px, 0.5 s, cubic-bezier(0.2, 0.7, 0.2, 1)) se apaga.

### Don't:

- **Don't** usar gradientes violeta o azul, tarjetas con borde y sombra suave, ilustraciones 3D ni emojis de adorno (plantilla SaaS genérica).
- **Don't** usar neón, fotos de gente entrenando como fondo ni textos en mayúsculas gritando (app fitness ruidosa).
- **Don't** armar tablas grises con bordes, look Bootstrap ni iconos multicolor (panel de admin viejo).
- **Don't** usar transparencias con blur, brillos ni reflejos (glassmorphism).
- **Don't** poner texto blanco sobre amarillo, ni amarillo como fondo de una sección.
- **Don't** usar verde o rojo para algo que no sea «al día» o «vencido/error».
