# GymAccess

App para gestionar un gimnasio de punta a punta: quién está al día, quién entró, cuánto se cobró y qué entrena cada alumno.
Una sola app para recepción, entrenadores, alumnos y la puerta, sobre los mismos datos.

- **Panel** (`/admin`): Inicio con widgets, Alumnos, Rutinas y Plan semanal, Caja y Productos, Ingresos, Estadísticas y Configuración.
- **App del alumno** (`/`, PWA): cuota, rutina del día, entrenamiento serie por serie, historial, rutinas propias y asistente virtual.
- **Puerta** (`/puerta`): pantalla con teclado donde el socio pone su DNI; valida la cuota y anota el ingreso.

Producto y usuarios: [PRODUCT.md](PRODUCT.md) · Diseño: [DESIGN.md](DESIGN.md) · Seguridad: [SEGURIDAD.md](SEGURIDAD.md).

## Stack

Vite + React 18 + TypeScript · Supabase (Postgres con RLS, Auth, Storage) · Vercel (estático + funciones en `api/`) · PWA con
`vite-plugin-pwa` · Vitest, pgTAP y Playwright · Asistente con la API de Claude (`api/asistente.ts`).

## Roles

| Rol           | Entra por                                | Puede                                                                                  |
| ------------- | ---------------------------------------- | -------------------------------------------------------------------------------------- |
| Administrador | `/acceso` (email + contraseña)           | Todo: caja, precios, personal, marca, estadísticas, anular cobros                      |
| Entrenador    | `/acceso`                                | Alumnos y rutinas. Con `puede_alta`: altas, cobros (hasta 30 % de descuento) y precios |
| Puerta        | `/acceso` con su cuenta (va a `/puerta`) | Solo anotar ingresos (máximo 60 por minuto)                                            |
| Alumno        | `/` con DNI + PIN de 6 números           | Sus datos, su rutina y sus entrenamientos (token de sesión de 90 días)                 |

El alumno activa su cuenta con un **código de recepción** de 8 números y elige su PIN. Detalles en [SEGURIDAD.md](SEGURIDAD.md).

## Estructura

```
api/                 funciones de Vercel: asistente.ts (chat del alumno), personal.ts (crea cuentas con la clave secreta)
src/
  data/              estado del panel (store.tsx), sesión del personal (auth.tsx), Caja y Productos (caja.ts), tipos
  lib/               lógica pura y testeada: fechas en la zona del gimnasio, caja, informes, rutinas, widgets, marca…
  pages/admin/       panel (caja/ tiene la sección Caja)
  pages/student/     app del alumno
  pages/Door.tsx     puerta
  components/, hooks/
supabase/
  schema.sql         esquema completo (tablas, RLS, funciones). Se puede volver a correr sin perder datos
  tests/             tests pgTAP
  datos-prueba*.sql  datos de ejemplo (y sus scripts de borrado)
tests/e2e/           Playwright
scripts/             gate.sh (quality gate), backlog.mjs, verificar-seguridad.mjs
docs/                backlog, calidad, auditorías
```

Las reglas de negocio viven en la base: cobros, vencimientos, topes de descuento y bloqueos de caja están en funciones
`security definer` de `schema.sql`. El cliente valida solo para mostrar errores antes.

## Desarrollo local

Requisitos: Node 22, pnpm (`corepack enable`), Docker y la [CLI de Supabase](https://supabase.com/docs/guides/local-development).

```bash
pnpm install
supabase start
supabase status -o env | tr -d '"' | sed -n 's/^API_URL=/VITE_SUPABASE_URL=/p; s/^ANON_KEY=/VITE_SUPABASE_ANON_KEY=/p' > .env.local
pnpm dev
```

Para crear el primer administrador, seguí `supabase/primer-admin.sql`. Variables de entorno: ver [.env.example](.env.example)
(`SUPABASE_SERVICE_ROLE_KEY` y `ANTHROPIC_API_KEY` son solo del servidor; sin la de Anthropic el asistente queda apagado).

## Calidad

```bash
pnpm gate            # lint + formato (archivos cambiados) + tipos + unit
pnpm gate all        # + build + pgTAP + e2e (necesita Supabase local)
```

El mismo gate corre en CI (`.github/workflows/ci.yml`). Detalle de cada alcance en [docs/calidad.md](docs/calidad.md).

## Deploy

Producción: Vercel + un proyecto de Supabase por gimnasio.

1. Correr `supabase/schema.sql` entero en el SQL Editor de Supabase.
2. En Supabase Auth: registro público **apagado** y contraseña mínima de 6 caracteres.
3. En Vercel: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` y, opcional, `ANTHROPIC_API_KEY`.
4. `node scripts/verificar-seguridad.mjs` tiene que decir **Todo OK**.

Pasos completos y su porqué en [SEGURIDAD.md](SEGURIDAD.md).

## Backlog

Fuente de verdad: [docs/backlog.md](docs/backlog.md) (el Excel `docs/backlog.xlsx` se regenera con `pnpm backlog excel`).

```bash
pnpm backlog listas          # lo que se puede tomar ya
pnpm backlog show GA-25      # una tarea
pnpm backlog check           # valida el archivo
```

Con Claude Code: `/gym-task` toma una tarea y la lleva hasta el PR. La skill `leer-codebase` (`.claude/skills/`) reparte la
lectura del código entre subagentes Haiku antes de una revisión grande.
