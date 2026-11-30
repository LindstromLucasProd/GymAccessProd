# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Administrador / recepción:** cobra cuotas, mira los ingresos por la puerta, las estadísticas y la configuración del gimnasio (precios, entrenadores). Trabaja en el mostrador, muchas veces con gente esperando.
- **Entrenadores:** gestionan alumnos y rutinas entre una serie y otra. Algunos tienen permiso para dar de alta alumnos, cobrar y ver precios.
- **Alumnos:** desde el celular (PWA) ven su cuota, su rutina, entrenan y revisan su historial; tienen un asistente virtual.
- **Puerta:** pantalla sin sesión que valida el DNI de quien entra y deja registrado el ingreso.
- **Dueño del gimnasio (futuro):** en el modelo SaaS, accede solo a un panel propio para administrar la marca de su gimnasio (colores, logo de su app). Todavía no existe.

## Product Purpose

Gestionar un gimnasio de punta a punta: quién está al día, quién entró, cuánto se cobró y qué entrena cada alumno. El éxito es que cada pantalla responda en un segundo la pregunta de quien la mira (¿está al día?, ¿cuánto entró hoy?, ¿qué me toca ahora?).

## Positioning

Una sola app para recepción, entrenadores, alumnos y la puerta del gimnasio, sobre los mismos datos: el ingreso por la puerta, la cuota y la rutina del alumno están conectados.

## Operating Context

- Hoy se programa como si cada gimnasio tuviera su propio deploy (Vercel) y su propia base (Supabase).
- El destino es un SaaS para muchos gimnasios, donde cada gimnasio tiene "su propia" PWA con su marca. La infraestructura de deploy para eso está sin decidir (en el backlog).
- Gimnasios en Argentina y la región; moneda y textos en castellano rioplatense.

## Capabilities and Constraints

- Stack: Vite + React + TypeScript, Supabase (Postgres con RLS), Vercel.
- Roles: administrador, entrenador (con o sin permiso de alta/cobro), alumno, puerta sin sesión.
- Hoy la puerta valida por DNI. Sin decidir: si se suman reconocimiento facial, huella dactilar, QR desde la app del alumno, tarjetas NFC o lectores de código de barras, según lo que tenga cada gimnasio (en el backlog para investigar).
- Sin decidir: modelo multi-gimnasio, panel del dueño y personalización de marca por gimnasio.

## Brand Commitments

- Nombre: GymAccess. La identidad visual vigente está en `DESIGN.md` («El Tablero de Pista»).
- Voz: castellano rioplatense, directo y corto.

## Evidence on Hand

- Datos de prueba locales: `supabase/datos-prueba.sql` (alumnos, ingresos, pagos y entrenamientos ficticios).
- No hay testimonios, clientes, métricas ni casos publicados: no inventarlos.

## Product Principles

1. Cada pantalla responde una pregunta en un segundo.
2. El mismo dato se ve igual en todas las pantallas y en cualquier dispositivo.
3. El dinero y los ingresos son del administrador; cada rol ve solo lo que necesita.
4. Pensar cada decisión para que sirva mañana a muchos gimnasios, sin construir el SaaS antes de tiempo.

## Accessibility & Inclusion

WCAG 2.1 AA como piso. Uso rápido: recepción con gente esperando y alumnos con el celular en una mano (ver `DESIGN.md`).
