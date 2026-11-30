-- ════════════════════════════════════════════════════════════════════════════
--  GymAccess — esquema de base de datos (Supabase / PostgreSQL)
--  Correr entero en Supabase → SQL Editor → New query → Run.
--  Se puede volver a correr sin perder datos.
--
--  Seguridad:
--   · Todas las tablas tienen RLS. La clave pública (rol `anon`) NO lee ninguna
--     tabla: solo puede usar las funciones de la puerta y de la app del alumno.
--   · La tabla `personal` define quién es administrador y quién es entrenador (rol 'personal').
--   · El dinero (pagos y precios) y los ingresos de la puerta solo los ve el administrador.
--   · Los entrenadores ven alumnos y rutinas. Con el permiso `puede_alta` también dan de alta alumnos, cobran cuotas y ven
--     los precios de los planes (pero no ven el historial de cobros, ni los ingresos, ni las estadísticas).
-- ════════════════════════════════════════════════════════════════════════════

-- Más seguridad (auditoría de 2026-11):
--   · El alumno entra con DNI + PIN de 6 números (lo da recepción). Al entrar recibe un token de sesión al azar: todas
--     las funciones del alumno piden ese token, nunca el DNI solo. El DNI no es un secreto.
--   · La puerta usa una cuenta propia (tabla `puertas`): la clave pública ya no anota ingresos.
--   · Las cuentas del personal y de la puerta las crea el servidor (api/personal.ts). El registro público de
--     Supabase Auth tiene que estar APAGADO (ver SEGURIDAD.md).

-- PIN y tokens con hash (bcrypt y sha256). En Supabase pgcrypto vive en el esquema `extensions`.
create extension if not exists pgcrypto with schema extensions;
-- ─── Zona horaria del gimnasio ───────────────────────────────────────────────
-- Va antes de hoy_gimnasio() porque esa función (language sql) valida la tabla al crearse.
-- Una sola fila: la zona que elige el administrador. Re-correr el archivo no la pisa.
create table if not exists public.gimnasio (
  id           boolean primary key default true check (id),
  zona_horaria text not null default 'America/Argentina/Buenos_Aires'
);
alter table public.gimnasio drop constraint if exists gimnasio_zona_valida;
alter table public.gimnasio add constraint gimnasio_zona_valida check (zona_horaria in (
  'America/Argentina/Buenos_Aires', 'America/Montevideo', 'America/Santiago', 'America/Asuncion',
  'America/La_Paz', 'America/Sao_Paulo', 'America/Lima', 'America/Bogota', 'America/Mexico_City', 'Europe/Madrid'
));
insert into public.gimnasio (id) values (true) on conflict do nothing;
alter table public.gimnasio enable row level security;
-- Nadie escribe la tabla directo: solo fijar_zona_gimnasio(). La lectura va por zona_gimnasio().
revoke all on public.gimnasio from anon, authenticated;

-- Zona horaria del gimnasio (si no hay fila, Argentina). Lo puede leer cualquiera: la puerta la necesita sin sesión.
create or replace function public.zona_gimnasio() returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select g.zona_horaria from public.gimnasio g where g.id = true), 'America/Argentina/Buenos_Aires')
$$;

-- Sonidos de la puerta: uno para cuando entra y otro para cuando no. La app los genera (src/lib/sonidos.ts):
-- acá solo se guarda cuál eligió el administrador. Las listas de los check son las mismas que las de la app.
alter table public.gimnasio add column if not exists sonido_aceptado text not null default 'campanita';
alter table public.gimnasio add column if not exists sonido_rechazado text not null default 'chicharra';
alter table public.gimnasio drop constraint if exists gimnasio_sonido_aceptado_valido;
alter table public.gimnasio add constraint gimnasio_sonido_aceptado_valido
  check (sonido_aceptado in ('campanita', 'doble_pip', 'escalera', 'silencio'));
alter table public.gimnasio drop constraint if exists gimnasio_sonido_rechazado_valido;
alter table public.gimnasio add constraint gimnasio_sonido_rechazado_valido
  check (sonido_rechazado in ('chicharra', 'doble_grave', 'bajada', 'silencio'));

create or replace function public.sonidos_puerta() returns json
language sql stable security definer set search_path = public as $$
  select json_build_object('aceptado', g.sonido_aceptado, 'rechazado', g.sonido_rechazado)
  from public.gimnasio g where g.id = true
$$;

create or replace function public.fijar_sonidos_puerta(p_aceptado text, p_rechazado text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not es_admin() then raise exception 'Solo el administrador puede cambiar los sonidos de la puerta'; end if;
  if p_aceptado is null or p_aceptado not in ('campanita', 'doble_pip', 'escalera', 'silencio')
     or p_rechazado is null or p_rechazado not in ('chicharra', 'doble_grave', 'bajada', 'silencio') then
    raise exception 'Sonido no válido';
  end if;
  update public.gimnasio set sonido_aceptado = p_aceptado, sonido_rechazado = p_rechazado where id = true;
end $$;

-- Fecha de "hoy" en el gimnasio (no en UTC).
create or replace function public.hoy_gimnasio() returns date
language sql stable set search_path = public as $$
  select (now() at time zone public.zona_gimnasio())::date
$$;

-- Solo el administrador cambia la zona. Lista igual a la del check de la tabla.
-- Con cajas cerradas no se cambia: el día de cada movimiento sale de la zona, así que un pago ya arqueado podría pasar
-- a otro día y contarse en dos arqueos. El lock espera a los cierres en curso y frena los nuevos hasta terminar.
create or replace function public.fijar_zona_gimnasio(p_zona text) returns text
language plpgsql security definer set search_path = public as $$
begin
  if not es_admin() then raise exception 'Solo el administrador puede cambiar la zona horaria'; end if;
  if p_zona is null or p_zona not in (
    'America/Argentina/Buenos_Aires', 'America/Montevideo', 'America/Santiago', 'America/Asuncion',
    'America/La_Paz', 'America/Sao_Paulo', 'America/Lima', 'America/Bogota', 'America/Mexico_City', 'Europe/Madrid'
  ) then raise exception 'Zona horaria no válida'; end if;
  if p_zona = zona_gimnasio() then return p_zona; end if;
  lock table public.cajas in exclusive mode;
  if exists (select 1 from public.cajas where cerrada_en is not null) then
    raise exception 'No se puede cambiar la zona horaria porque ya hay cajas cerradas: sus movimientos podrían pasar a otro día y contarse en dos arqueos.';
  end if;
  insert into public.gimnasio (id, zona_horaria) values (true, p_zona)
  on conflict (id) do update set zona_horaria = excluded.zona_horaria;
  return p_zona;
end $$;

-- ─── Tablas ──────────────────────────────────────────────────────────────────
create table if not exists public.planes (
  id     text primary key,                 -- 'mensual' | 'trimestral' | 'anual' | 'dia'
  nombre text not null,
  corto  text not null,
  precio integer not null check (precio >= 0),
  dias   integer not null check (dias > 0),
  orden  integer not null default 0
);
-- Duración en MESES de calendario (del día 5 al día 5 del mes siguiente, sin importar cuántos días tenga cada mes).
-- null = plan por día. `dias` queda solo como referencia.
alter table public.planes add column if not exists meses integer check (meses is null or meses > 0);
update public.planes set meses = case id when 'mensual' then 1 when 'trimestral' then 3 when 'anual' then 12 end
  where meses is null and id in ('mensual', 'trimestral', 'anual');
-- Plan activo = se ofrece en las altas y en los cobros. Desactivarlo no toca a los alumnos que ya lo tienen ni los cobros hechos.
alter table public.planes add column if not exists activo boolean not null default true;
-- Siempre tiene que quedar al menos un plan activo (si no, no se podría dar de alta ni cobrar a nadie).
create or replace function public.planes_dejar_uno_activo() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.activo = false and old.activo and not exists (select 1 from planes where activo and id <> new.id) then
    raise exception 'Tiene que haber al menos un plan activo';
  end if;
  return new;
end $$;
drop trigger if exists planes_un_activo on public.planes;
create trigger planes_un_activo before update of activo on public.planes
  for each row execute function public.planes_dejar_uno_activo();

create table if not exists public.personal (
  usuario_id uuid primary key references auth.users (id) on delete cascade,
  nombre     text not null,
  rol        text not null check (rol in ('administrador', 'personal'))
);
alter table public.personal add column if not exists email      text;
-- Permiso para dar de alta alumnos, cobrar cuotas y ver los precios (los administradores siempre pueden).
alter table public.personal add column if not exists puede_alta boolean not null default false;

create table if not exists public.rutinas (
  id          uuid primary key default gen_random_uuid(),
  titulo      text not null check (length(titulo) between 1 and 80),
  -- [{id, nombre, series, reps, kg, fotos?, detalle?: [{reps, kg}] (una por serie), descanso?: segundos}]
  ejercicios  jsonb not null default '[]'::jsonb,
  actualizada timestamptz not null default now()
);

-- Plan de la rutina armado en el editor (días, bloques, técnicas, alternativas). `ejercicios` queda como la lista simple que lee
-- la app del alumno (el Día 1 de la última versión publicada).
alter table public.rutinas add column if not exists plan jsonb
  check (plan is null or (jsonb_typeof(plan) = 'object' and length(plan::text) <= 80000));

-- Carpetas con las que el personal ordena las rutinas (las ve y arma todo el personal). `color` es uno de los seis de la paleta de la app.
-- Al borrar una carpeta, sus rutinas no se borran: quedan «sin carpeta».
create table if not exists public.carpetas_rutinas (
  id     uuid primary key default gen_random_uuid(),
  nombre text not null check (length(btrim(nombre)) between 1 and 40),
  color  text not null default 'hip' check (color in ('hip', 'fue', 'gra', 'res', 'sal', 'ocr')),
  creada timestamptz not null default now()
);
alter table public.rutinas add column if not exists carpeta_id uuid references public.carpetas_rutinas (id) on delete set null;
create index if not exists rutinas_carpeta_idx on public.rutinas (carpeta_id);
-- Rutinas de un solo día (asistente «Crear rutina»): para qué es, para qué nivel y si todavía es un borrador (no se puede asignar).
alter table public.rutinas add column if not exists objetivo text check (objetivo is null or objetivo in ('hip', 'fue', 'gra', 'res', 'sal'));
alter table public.rutinas add column if not exists nivel    smallint check (nivel is null or nivel between 1 and 3);
alter table public.rutinas add column if not exists borrador boolean not null default false;

create table if not exists public.alumnos (
  dni       text primary key check (dni ~ '^\d{7,8}$'),
  nombre    text not null check (length(nombre) between 1 and 80),
  telefono  text,
  plan      text not null references public.planes (id),
  vence     date not null,                -- último día cubierto por la cuota
  alta      date not null default public.hoy_gimnasio(),
  rutina_id uuid references public.rutinas (id) on delete set null
);
-- Día del mes en que arranca el ciclo de la cuota (para que 31 → 28 → 31 no se corra de día).
alter table public.alumnos add column if not exists dia_ciclo smallint check (dia_ciclo between 1 and 31);
-- Dado de baja (null = alumno activo). Sale de las listas y no puede usar la app, pero su ficha, pagos y cobros se conservan.
-- Solo la cambian alumno_dar_de_baja y alumno_reactivar.
alter table public.alumnos add column if not exists baja timestamptz;
-- Foto del alumno (opcional): nombre del archivo en el bucket privado `alumnos`. Solo la cambia alumno_fijar_foto.
alter table public.alumnos add column if not exists foto text;

-- Apellido y nombre por separado. `nombre` queda como el nombre de pila; `apellido` es nuevo. Los dos se guardan con la primera letra
-- de cada palabra en mayúscula y el resto en minúscula (lo hace el disparador de abajo, así que vale para cualquier camino de carga).
-- `nombre_completo` («Apellido, Nombre») es lo que muestran las pantallas; si un alumno viejo todavía no tiene apellido, es solo el nombre.
alter table public.alumnos add column if not exists apellido text;
alter table public.alumnos drop constraint if exists alumnos_apellido_largo;
alter table public.alumnos add constraint alumnos_apellido_largo check (apellido is null or length(apellido) between 1 and 80);
alter table public.alumnos add column if not exists nombre_completo text
  generated always as (case when apellido is null then nombre else apellido || ', ' || nombre end) stored;

-- «maría  del CARMEN» → «María Del Carmen». Una palabra por vez: se pasa todo a minúscula y se sube la inicial.
create or replace function public.capitalizar_nombre(p_texto text) returns text
language sql immutable set search_path = public as $$
  select initcap(lower(btrim(regexp_replace(coalesce(p_texto, ''), '\s+', ' ', 'g'))))
$$;

create or replace function public.alumnos_normalizar_nombre() returns trigger
language plpgsql set search_path = public as $$
begin
  new.nombre := capitalizar_nombre(new.nombre);
  new.apellido := nullif(capitalizar_nombre(new.apellido), '');
  -- Quien carga un alumno con «Nombre Apellido» en un solo texto (seeds, pantallas viejas): la última palabra es el apellido.
  if new.apellido is null and tg_op = 'INSERT' and position(' ' in new.nombre) > 0 then
    new.apellido := regexp_replace(new.nombre, '^.*\s', '');
    new.nombre := regexp_replace(new.nombre, '\s+\S+$', '');
  end if;
  return new;
end $$;
drop trigger if exists alumnos_normalizar on public.alumnos;
create trigger alumnos_normalizar before insert or update of nombre, apellido on public.alumnos
  for each row execute function public.alumnos_normalizar_nombre();

-- Alumnos que ya estaban cargados con «Nombre Apellido» en un solo texto: la última palabra pasa a ser el apellido (una sola vez, porque
-- después de esto `apellido` ya no es null). Revisar los apellidos compuestos («Moreno Castro») desde la ficha del alumno.
update public.alumnos
   set apellido = regexp_replace(btrim(nombre), '^.*\s', ''),
       nombre   = regexp_replace(btrim(nombre), '\s+\S+$', '')
 where apellido is null and btrim(nombre) ~ '\s';

-- Cuándo se le asignó la rutina actual: la app del alumno la muestra solo durante 12 horas (después queda «no asignada»).
alter table public.alumnos add column if not exists rutina_asignada_en timestamptz;
create or replace function public.marcar_rutina_asignada() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.rutina_id is null then
    new.rutina_asignada_en := null;
  elsif tg_op = 'INSERT' or new.rutina_id is distinct from old.rutina_id then
    new.rutina_asignada_en := now();
  end if;
  return new;
end $$;
drop trigger if exists alumnos_rutina_asignada on public.alumnos;
create trigger alumnos_rutina_asignada before insert or update of rutina_id on public.alumnos
  for each row execute function public.marcar_rutina_asignada();
-- Alumnos que ya tenían rutina antes de este cambio: se cuenta como asignada ahora (una sola vez).
update public.alumnos set rutina_asignada_en = now() where rutina_id is not null and rutina_asignada_en is null;

create table if not exists public.pagos (
  id             uuid primary key default gen_random_uuid(),
  dni            text not null references public.alumnos (dni) on delete cascade,
  monto          integer not null check (monto > 0),
  medio          text not null check (medio in ('transferencia', 'efectivo', 'mercadopago')),
  plan           text not null references public.planes (id),
  fecha          timestamptz not null default now(),
  registrado_por uuid references auth.users (id)
);
-- Quién registró el pago. Si esa cuenta se borra (un entrenador o administrador que ya no está), el pago se conserva y queda sin autor;
-- antes la cuenta no se podía borrar mientras tuviera pagos.
alter table public.pagos drop constraint if exists pagos_registrado_por_fkey;
alter table public.pagos add constraint pagos_registrado_por_fkey foreign key (registrado_por) references auth.users (id) on delete set null;
-- Pago mixto (máximo 2 medios): son dos filas con el mismo `grupo`. Un pago simple tiene grupo null.
alter table public.pagos add column if not exists grupo uuid;
create index if not exists pagos_grupo_idx on public.pagos (grupo) where grupo is not null;
create index if not exists pagos_fecha_idx on public.pagos (fecha desc);
create index if not exists pagos_dni_idx on public.pagos (dni);

create table if not exists public.ingresos (
  id        uuid primary key default gen_random_uuid(),
  dni       text not null,                -- sin referencia: también se anotan DNI no registrados
  fecha     timestamptz not null default now(),
  resultado text not null check (resultado in ('permitido', 'rechazado', 'no_registrado'))
);
create index if not exists ingresos_fecha_idx on public.ingresos (fecha desc);
create index if not exists ingresos_dni_idx on public.ingresos (dni);

create table if not exists public.entrenamientos (
  id         uuid primary key default gen_random_uuid(),
  dni        text not null references public.alumnos (dni) on delete cascade,
  rutina_id  uuid,
  titulo     text not null,
  fecha      timestamptz not null default now(),
  series     integer not null,
  volumen    numeric not null,              -- kg totales levantados
  minutos    integer not null,
  ejercicios jsonb not null default '[]'::jsonb  -- [{nombre, series: [[reps, kg], ...]}]
);
create index if not exists entrenamientos_dni_fecha_idx on public.entrenamientos (dni, fecha desc);

-- Rutinas que se arma el propio alumno (máximo 8 por alumno; se controla en alumno_guardar_rutina).
-- Se leen y escriben SOLO con las funciones de abajo: la tabla no tiene reglas de acceso, así que nadie la toca directo.
create table if not exists public.rutinas_alumno (
  id         uuid primary key,
  dni        text not null references public.alumnos (dni) on delete cascade,
  titulo     text not null,
  ejercicios jsonb not null default '[]'::jsonb,   -- mismo formato que `rutinas.ejercicios` (sin fotos)
  creada     timestamptz not null default now()
);
create index if not exists rutinas_alumno_dni_idx on public.rutinas_alumno (dni, creada);
-- Rutinas armadas por días y bloques (mismo formato que `rutinas.plan`). `ejercicios` queda con el Día 1, para las pantallas de antes.
alter table public.rutinas_alumno add column if not exists plan jsonb
  check (plan is null or (jsonb_typeof(plan) = 'object' and length(plan::text) <= 80000));

-- Ajustes y datos personales del alumno. El peso va siempre en kg y la altura en cm; la app lo muestra en kg o lb según `unidad`.
create table if not exists public.alumno_ajustes (
  dni      text primary key references public.alumnos (dni) on delete cascade,
  unidad   text not null default 'kg' check (unidad in ('kg', 'lb')),
  descanso integer check (descanso between 0 and 600),   -- descanso promedio en segundos (null = el de siempre)
  edad     integer check (edad between 5 and 120),
  peso     numeric check (peso between 20 and 500),
  altura   integer check (altura between 80 and 260),
  sexo     text
);
-- Opciones de sexo: se reemplaza la regla para que las bases que ya tenían la tabla también acepten «otro».
alter table public.alumno_ajustes drop constraint if exists alumno_ajustes_sexo_check;
alter table public.alumno_ajustes add constraint alumno_ajustes_sexo_check check (sexo in ('masculino', 'femenino', 'otro', 'no_dice'));
-- Avisos al terminar un descanso (sonido, vibración y pantalla) y modo del descanso: 'completa' (cuenta entera) o 'barra'.
alter table public.alumno_ajustes add column if not exists sonido boolean not null default true;
alter table public.alumno_ajustes add column if not exists vibracion boolean not null default true;
alter table public.alumno_ajustes add column if not exists pantalla boolean not null default true;
alter table public.alumno_ajustes add column if not exists descanso_modo text not null default 'completa';
alter table public.alumno_ajustes drop constraint if exists alumno_ajustes_descanso_modo_check;
alter table public.alumno_ajustes add constraint alumno_ajustes_descanso_modo_check check (descanso_modo in ('completa', 'barra'));

-- Quién anotó cada ingreso (la cuenta de la puerta o el personal): sirve para el límite por minuto y para auditar.
alter table public.ingresos add column if not exists registrado_por uuid;
create index if not exists ingresos_registrado_idx on public.ingresos (registrado_por, fecha desc);

-- Cuentas de las pantallas de la puerta (monitor/tablet de la entrada). Solo pueden anotar ingresos.
create table if not exists public.puertas (
  usuario_id uuid primary key references auth.users (id) on delete cascade,
  nombre     text not null check (length(nombre) between 1 and 80),
  email      text
);

-- PIN del alumno (bcrypt). Lo crea el propio alumno al activar su cuenta (alumno_activar); el personal nunca lo ve.
-- Los intentos fallidos bloquean el DNI de forma progresiva (15 min, 1 h, 24 h; ver alumno_ingresar).
create table if not exists public.alumno_acceso (
  dni             text primary key references public.alumnos (dni) on delete cascade,
  pin_hash        text not null,
  intentos        integer not null default 0,
  bloqueado_hasta timestamptz,
  actualizado     timestamptz not null default now()
);

-- Código de activación (bcrypt, 8 números, un solo uso). Lo genera recepción; con DNI + código el alumno crea su PIN.
-- Vence a los 7 días y se borra al usarlo o tras 5 intentos fallidos. Uno por alumno: generar otro reemplaza al anterior.
create table if not exists public.alumno_activacion (
  dni         text primary key references public.alumnos (dni) on delete cascade,
  codigo_hash text not null,
  expira      timestamptz not null,
  intentos    integer not null default 0,
  creado      timestamptz not null default now()
);

-- Sesiones del alumno: solo se guarda el sha256 del token (si se filtra la tabla, los tokens no sirven).
create table if not exists public.alumno_sesiones (
  token_hash text primary key,
  dni        text not null references public.alumnos (dni) on delete cascade,
  creada     timestamptz not null default now(),
  expira     timestamptz not null
);
create index if not exists alumno_sesiones_dni_idx on public.alumno_sesiones (dni, creada);

-- Intentos fallidos de ingreso por minuto, entre todos los DNI: frena a quien prueba un PIN en muchos DNI.
create table if not exists public.acceso_fallos (
  minuto timestamptz primary key,
  n      integer not null default 0
);

-- Registro de cambios (quién, cuándo, qué) en alumnos, rutinas, pagos, planes, personal y puertas. Solo lo lee el administrador.
create table if not exists public.auditoria (
  id        bigint generated always as identity primary key,
  fecha     timestamptz not null default now(),
  usuario   uuid,
  tabla     text not null,
  operacion text not null,
  clave     text,
  antes     jsonb,
  despues   jsonb
);
create index if not exists auditoria_fecha_idx on public.auditoria (fecha desc);

-- Cómo armó cada administrador su Inicio (widgets, tamaños y orden). Cada uno ve y cambia SOLO el suyo.
create table if not exists public.inicio_personalizado (
  usuario_id  uuid primary key references auth.users (id) on delete cascade,
  layout      jsonb not null check (jsonb_typeof(layout) = 'array' and jsonb_array_length(layout) <= 40 and length(layout::text) <= 12000),
  actualizado timestamptz not null default now()
);

-- Plan semanal: qué sesión (un día de una rutina) toca cada día, para todos o separado por género.
-- Una fila por semana (su lunes). `borrador` es lo que arma el personal; `publicado`, lo que ven los alumnos.
-- Si una semana no tiene fila, rige la última anterior marcada `repetir`.
create table if not exists public.plan_semanal (
  semana      date primary key check (extract(isodow from semana) = 1),
  borrador    jsonb not null check (jsonb_typeof(borrador) = 'array' and jsonb_array_length(borrador) = 7 and length(borrador::text) <= 8000),
  publicado   jsonb check (publicado is null or (jsonb_typeof(publicado) = 'array' and jsonb_array_length(publicado) = 7 and length(publicado::text) <= 8000)),
  repetir     boolean not null default true,
  actualizado timestamptz not null default now()
);

-- Planes iniciales (los precios se pueden cambiar después en el Table Editor).
insert into public.planes (id, nombre, corto, precio, dias, orden, meses) values
  ('mensual',    'Mensual pase libre', 'Mensual',    32000,  30,  1, 1),
  ('trimestral', 'Trimestral',         'Trimestral', 85000,  90,  2, 3),
  ('anual',      'Anual',              'Anual',      300000, 365, 3, 12),
  ('dia',        'Día suelto',         'Día',        6000,   1,   4, null)
on conflict (id) do nothing;

-- ─── Roles ───────────────────────────────────────────────────────────────────
-- "security definer": leen `personal` sin pasar por sus reglas (evita un bucle).
create or replace function public.es_personal() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from personal where usuario_id = auth.uid())
$$;

create or replace function public.es_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from personal where usuario_id = auth.uid() and rol = 'administrador')
$$;

-- Quién puede dar de alta alumnos y cobrar cuotas (y ver precios): el administrador y los entrenadores con el permiso `puede_alta`.
create or replace function public.puede_dar_altas() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from personal where usuario_id = auth.uid() and (rol = 'administrador' or puede_alta))
$$;

-- La cuenta de una pantalla de puerta.
create or replace function public.es_puerta() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from puertas where usuario_id = auth.uid())
$$;

-- ─── Reglas de acceso (RLS) ─────────────────────────────────────────────────
alter table public.planes         enable row level security;
alter table public.personal       enable row level security;
alter table public.rutinas        enable row level security;
alter table public.carpetas_rutinas enable row level security;
alter table public.alumnos        enable row level security;
alter table public.pagos          enable row level security;
alter table public.ingresos       enable row level security;
alter table public.entrenamientos enable row level security;
alter table public.rutinas_alumno enable row level security;
alter table public.alumno_ajustes enable row level security;
alter table public.puertas         enable row level security;
alter table public.alumno_acceso   enable row level security;
alter table public.alumno_activacion enable row level security;
alter table public.alumno_sesiones enable row level security;
alter table public.acceso_fallos   enable row level security;
alter table public.auditoria       enable row level security;
alter table public.inicio_personalizado enable row level security;
alter table public.plan_semanal    enable row level security;

-- La clave pública no toca ninguna tabla. Nadie puede vaciar tablas con TRUNCATE (no respeta RLS).
revoke all on all tables in schema public from anon;
revoke truncate on all tables in schema public from authenticated;
-- PIN, sesiones y contadores: sin reglas de acceso y sin permisos; solo se tocan desde funciones.
revoke all on public.alumno_acceso, public.alumno_activacion, public.alumno_sesiones, public.acceso_fallos from authenticated;
-- Lo mismo para lo que se cree más adelante: ni tablas ni funciones nuevas quedan abiertas por defecto.
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke execute on functions from anon, authenticated;
alter default privileges revoke execute on functions from public;   -- el "todos pueden" de PostgreSQL es global, no por esquema

-- Puertas: cada pantalla ve su fila; el administrador ve todas. Se crean y borran solo desde el servidor / funciones.
drop policy if exists puertas_lectura on public.puertas;
create policy puertas_lectura on public.puertas for select to authenticated using (usuario_id = auth.uid() or es_admin());

-- Auditoría: solo la lee el administrador; nadie la edita (la escriben los disparadores).
drop policy if exists auditoria_admin on public.auditoria;
create policy auditoria_admin on public.auditoria for select to authenticated using (es_admin());
revoke insert, update, delete on public.auditoria from authenticated;

-- Inicio personalizado: cada administrador lee y escribe únicamente su propia fila.
drop policy if exists inicio_propio on public.inicio_personalizado;
create policy inicio_propio on public.inicio_personalizado for all to authenticated
  using (usuario_id = auth.uid() and es_admin()) with check (usuario_id = auth.uid() and es_admin());
revoke all on public.inicio_personalizado from anon;
grant select, insert, update on public.inicio_personalizado to authenticated;

-- Plan semanal: lo arma el personal (administrador y entrenadores). Los alumnos lo leen solo con alumno_plan_hoy().
drop policy if exists plan_semanal_personal on public.plan_semanal;
create policy plan_semanal_personal on public.plan_semanal for all to authenticated using (es_personal()) with check (es_personal());
revoke all on public.plan_semanal from anon;
grant select, insert, update, delete on public.plan_semanal to authenticated;

-- Planes: tienen precios (dinero) → solo el administrador; el personal usa listar_planes().
drop policy if exists planes_admin on public.planes;
create policy planes_admin on public.planes for all to authenticated using (es_admin()) with check (es_admin());

-- Personal: cada uno ve su fila; el administrador ve a todos.
drop policy if exists personal_lectura on public.personal;
create policy personal_lectura on public.personal for select to authenticated using (usuario_id = auth.uid() or es_admin());

-- Rutinas: todo el personal.
drop policy if exists rutinas_personal on public.rutinas;
create policy rutinas_personal on public.rutinas for all to authenticated using (es_personal()) with check (es_personal());

-- Carpetas de rutinas: todo el personal.
drop policy if exists carpetas_rutinas_personal on public.carpetas_rutinas;
create policy carpetas_rutinas_personal on public.carpetas_rutinas for all to authenticated using (es_personal()) with check (es_personal());

-- Alumnos: el personal los ve y edita nombre, teléfono y rutina.
-- Las altas y la cuota solo cambian con alta_alumno / registrar_cobro (fechas calculadas acá).
drop policy if exists alumnos_lectura on public.alumnos;
create policy alumnos_lectura on public.alumnos for select to authenticated using (es_personal());
drop policy if exists alumnos_edicion on public.alumnos;
create policy alumnos_edicion on public.alumnos for update to authenticated using (es_personal()) with check (es_personal());
revoke update on public.alumnos from authenticated;
grant update (nombre, apellido, telefono, rutina_id) on public.alumnos to authenticated;

-- Pagos: solo el administrador los ve. Se crean solo con funciones.
drop policy if exists pagos_admin on public.pagos;
create policy pagos_admin on public.pagos for select to authenticated using (es_admin());

-- Ingresos de la puerta: solo el administrador. Entrenamientos: el personal los ve. Se escriben solo con funciones.
drop policy if exists ingresos_personal on public.ingresos;
drop policy if exists ingresos_admin on public.ingresos;
create policy ingresos_admin on public.ingresos for select to authenticated using (es_admin());
drop policy if exists entrenamientos_personal on public.entrenamientos;
create policy entrenamientos_personal on public.entrenamientos for select to authenticated using (es_personal());

-- ─── Funciones del personal ──────────────────────────────────────────────────
-- Día del ciclo de la cuota: si la cuota está vigente se mantiene el de siempre; si está vencida (o es un alumno
-- nuevo) arranca un ciclo nuevo hoy.
create or replace function public.dia_de_ciclo(p_vence date, p_dia integer) returns integer
language sql stable set search_path = public as $$
  select case
    when p_vence is not null and p_vence >= hoy_gimnasio() then coalesce(p_dia, extract(day from p_vence)::int)
    else extract(day from hoy_gimnasio())::int
  end
$$;

-- Nuevo vencimiento si paga `p_plan` hoy (misma regla en altas y renovaciones).
--  · Cuota vigente (paga antes de vencer): se suma el plan al vencimiento actual → NO se corre la fecha.
--    Ej.: vence el 5/12 y paga el 28/11 → vence el 5/1.
--  · Cuota vencida o alumno nuevo: el ciclo arranca hoy. Ej.: paga el 12/12 → vence el 12/1.
--  · Los planes duran meses de calendario (del 5 al 5 del mes siguiente, sin importar los días de cada mes);
--    si el mes que viene no tiene ese día (31) queda el último día del mes, y después vuelve a su día.
--  · Día suelto: cubre hoy sin recortar una cuota vigente.
drop function if exists public.proximo_vencimiento(date, text);
create or replace function public.proximo_vencimiento(p_vence date, p_plan text, p_dia integer default null) returns date
language plpgsql stable set search_path = public as $$
declare
  v_meses integer;
  v_base  date := greatest(coalesce(p_vence, hoy_gimnasio()), hoy_gimnasio());
  v_dia   integer := dia_de_ciclo(p_vence, p_dia);
  v_mes   date;
begin
  select meses into v_meses from planes where id = p_plan;
  if v_meses is null then return v_base; end if;
  v_mes := (date_trunc('month', v_base) + make_interval(months => v_meses))::date;       -- 1° del mes de destino
  return v_mes + (least(v_dia, extract(day from (v_mes + interval '1 month' - interval '1 day'))::int) - 1);
end $$;

-- Planes para los formularios: el precio solo lo reciben quienes pueden cobrar (administrador y entrenadores con permiso).
drop function if exists public.listar_planes();
create or replace function public.listar_planes()
returns table (id text, nombre text, corto text, dias integer, precio integer, meses integer, activo boolean)
language sql stable security definer set search_path = public as $$
  select p.id, p.nombre, p.corto, p.dias, case when puede_dar_altas() then p.precio end, p.meses, p.activo
  from planes p
  where es_personal()
  order by p.orden
$$;

-- anotar_pagos (el pago de una cuota en alta_alumno y registrar_cobro) está más abajo, en «Caja y Productos»:
-- desde GA-14 cada pago queda colgado de un cobro.

-- Alta de alumno: se cobra siempre en el momento. Por defecto, el precio del plan; con p_monto (total) se cobra otro monto
-- (descuento, promo, etc.), igual que en la renovación.
-- Pago mixto (p_medio2 + p_monto2 = lo que se paga con el 2.º medio): quien da el alta ve el precio, así que puede dividirlo.
-- Los parámetros nuevos tienen valor por defecto: las pantallas viejas siguen funcionando.
drop function if exists public.alta_alumno(text, text, text, text, text);
drop function if exists public.alta_alumno(text, text, text, text, text, text, integer);
drop function if exists public.alta_alumno(text, text, text, text, text, text, integer, integer);
-- p_apellido: el apellido por separado. Si no viene (pantallas viejas), el nombre tiene que traer «Nombre Apellido» y la última palabra
-- pasa a ser el apellido (lo resuelve el disparador alumnos_normalizar).
create or replace function public.alta_alumno(p_dni text, p_nombre text, p_telefono text, p_plan text, p_medio text, p_medio2 text default null, p_monto2 integer default null, p_monto integer default null, p_apellido text default null)
returns void
language plpgsql security definer set search_path = public as $$
declare v_precio integer; v_total integer; v_activo boolean; v_cobro uuid; v_vence date; v_ciclo integer;
begin
  if not puede_dar_altas() then raise exception 'No tenés permiso para dar de alta alumnos'; end if;
  if p_dni !~ '^\d{7,8}$' then raise exception 'El DNI tiene que tener 7 u 8 números'; end if;
  if coalesce(trim(p_nombre), '') = '' then raise exception 'Falta el nombre'; end if;
  if coalesce(trim(p_apellido), '') = '' and position(' ' in btrim(p_nombre)) = 0 then raise exception 'Falta el apellido'; end if;
  if exists (select 1 from alumnos where dni = p_dni and baja is not null) then
    raise exception 'Ese alumno está dado de baja: reactivalo desde su ficha';
  end if;
  if exists (select 1 from alumnos where dni = p_dni) then raise exception 'Ya hay un alumno con ese DNI'; end if;
  select precio, activo into v_precio, v_activo from planes where id = p_plan;
  if v_precio is null then raise exception 'Plan inválido'; end if;
  if not v_activo then raise exception 'Ese plan no está disponible'; end if;
  v_total := coalesce(p_monto, v_precio);
  if v_total <= 0 then raise exception 'Monto inválido'; end if;
  if p_medio2 is not null or p_monto2 is not null then
    if p_monto2 is null or p_monto2 <= 0 or p_monto2 >= v_total then raise exception 'El segundo pago tiene que ser menor al monto total'; end if;
  end if;

  insert into alumnos (dni, nombre, apellido, telefono, plan, vence, dia_ciclo)
  values (p_dni, trim(p_nombre), nullif(trim(coalesce(p_apellido, '')), ''), nullif(trim(coalesce(p_telefono, '')), ''), p_plan, proximo_vencimiento(null, p_plan),
          case when p_plan = 'dia' then null else extract(day from hoy_gimnasio())::int end)
  returning vence, dia_ciclo into v_vence, v_ciclo;
  v_cobro := anotar_pagos(p_dni, p_plan, p_medio, v_total - coalesce(p_monto2, 0), p_medio2, p_monto2);
  -- Si se anula este primer cobro, el alumno vuelve a quedar sin cuota vigente (vencida ayer).
  update cobros set vence_antes = hoy_gimnasio() - 1, vence_despues = v_vence, plan_antes = p_plan, dia_ciclo_antes = v_ciclo
   where id = v_cobro;
end $$;

-- Cobro de cuota (renovación): el administrador y los entrenadores con permiso. Puede ajustar el monto y dividirlo en dos medios:
-- p_monto = lo que se paga con el 1.er medio, p_monto2 = lo que se paga con el 2.º.
drop function if exists public.registrar_cobro(text, text, text, integer);
create or replace function public.registrar_cobro(p_dni text, p_plan text, p_medio text, p_monto integer, p_medio2 text default null, p_monto2 integer default null)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_precio integer; v_activo boolean; v_total bigint := coalesce(p_monto, 0)::bigint + coalesce(p_monto2, 0);
  v_cobro uuid; v_vence date; v_plan_antes text; v_ciclo integer; v_nuevo_vence date; v_baja timestamptz;
begin
  if not puede_dar_altas() then raise exception 'No tenés permiso para registrar cobros'; end if;
  select precio, activo into v_precio, v_activo from planes where id = p_plan;
  if v_precio is null then raise exception 'Plan inválido'; end if;
  if not v_activo then raise exception 'Ese plan no está disponible'; end if;
  select vence, plan, dia_ciclo, baja into v_vence, v_plan_antes, v_ciclo, v_baja from alumnos where dni = p_dni for update;
  if not found then raise exception 'No se encontró el alumno'; end if;
  if v_baja is not null then raise exception 'Ese alumno está dado de baja: reactivalo para cobrarle'; end if;
  -- Topes del monto: un entrenador puede hacer hasta 30 % de descuento (no puede renovar un anual cobrando $1);
  -- el administrador puede cobrar cualquier monto, pero nunca más de 3 veces el precio (evita errores de tipeo).
  if v_total > v_precio::bigint * 3 then raise exception 'El monto es mucho mayor al precio del plan: revisalo'; end if;
  if not es_admin() and v_total < ceil(v_precio * 0.7) then
    raise exception 'El monto no puede ser menor al 70 %% del precio del plan. Para un descuento mayor, pedíselo al administrador';
  end if;
  v_cobro := anotar_pagos(p_dni, p_plan, p_medio, p_monto, p_medio2, p_monto2);   -- valida medios y montos
  update alumnos
     set plan = p_plan,
         vence = proximo_vencimiento(vence, p_plan, dia_ciclo),
         dia_ciclo = case when p_plan = 'dia' then dia_ciclo else dia_de_ciclo(vence, dia_ciclo) end
   where dni = p_dni
  returning vence into v_nuevo_vence;
  update cobros set vence_antes = v_vence, vence_despues = v_nuevo_vence, plan_antes = v_plan_antes, dia_ciclo_antes = v_ciclo
   where id = v_cobro;
end $$;

-- ─── Cuentas del personal (solo el administrador) ───────────────────────────
-- Las cuentas de entrenadores y de la puerta las crea el servidor (api/personal.ts, con la clave secreta) y SOLO si el
-- email no tenía cuenta: así nadie puede registrar antes el email de un entrenador y quedarse con su acceso.
-- La función vieja que habilitaba una cuenta ya existente se borra.
drop function if exists public.habilitar_personal(text, text, boolean);

create or replace function public.personal_actualizar(p_usuario uuid, p_puede_alta boolean)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if not es_admin() then raise exception 'Solo el administrador puede cambiar permisos'; end if;
  update personal set puede_alta = coalesce(p_puede_alta, false) where usuario_id = p_usuario and rol = 'personal';
  if not found then raise exception 'No se encontró al entrenador'; end if;
end $$;

-- Quita el acceso y borra la cuenta de un entrenador o de otro administrador. Nadie puede borrar su propia cuenta, y siempre
-- queda al menos un administrador (aunque dos se quiten a la vez: se bloquean las filas de administradores para ir de a uno).
create or replace function public.personal_quitar(p_usuario uuid)
returns void
language plpgsql security definer set search_path = public as $$
declare v_rol text;
begin
  if not es_admin() then raise exception 'Solo el administrador puede quitar cuentas del personal'; end if;
  if p_usuario = auth.uid() then raise exception 'No podés quitar tu propia cuenta'; end if;
  perform 1 from personal where rol = 'administrador' for update;
  select rol into v_rol from personal where usuario_id = p_usuario;
  if v_rol is null then raise exception 'No se encontró esa cuenta'; end if;
  if v_rol = 'administrador' and (select count(*) from personal where rol = 'administrador') <= 1 then
    raise exception 'Tiene que quedar al menos un administrador';
  end if;
  delete from auth.users where id = p_usuario;   -- `personal` se borra en cascada
end $$;

-- Cambia el rol de una cuenta del personal: administrador <-> entrenador. No podés cambiar el tuyo y siempre queda al menos un
-- administrador. Al cambiar de rol el permiso «Cobros» vuelve a apagado (el administrador lo vuelve a dar si hace falta).
create or replace function public.personal_cambiar_rol(p_usuario uuid, p_rol text)
returns void
language plpgsql security definer set search_path = public as $$
declare v_actual text;
begin
  if not es_admin() then raise exception 'Solo el administrador puede cambiar roles'; end if;
  if p_rol is null or p_rol not in ('administrador', 'personal') then raise exception 'Rol inválido'; end if;
  if p_usuario = auth.uid() then raise exception 'No podés cambiar tu propio rol'; end if;
  perform 1 from personal where rol = 'administrador' for update;
  select rol into v_actual from personal where usuario_id = p_usuario;
  if v_actual is null then raise exception 'No se encontró esa cuenta'; end if;
  if v_actual = p_rol then return; end if;
  if v_actual = 'administrador' and (select count(*) from personal where rol = 'administrador') <= 1 then
    raise exception 'Tiene que quedar al menos un administrador';
  end if;
  update personal set rol = p_rol, puede_alta = false where usuario_id = p_usuario;
end $$;

-- Quita una pantalla de puerta y borra su cuenta.
create or replace function public.puerta_quitar(p_usuario uuid)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if not es_admin() then raise exception 'Solo el administrador puede quitar pantallas de puerta'; end if;
  if not exists (select 1 from puertas where usuario_id = p_usuario) then raise exception 'No se encontró esa pantalla'; end if;
  delete from auth.users where id = p_usuario;   -- `puertas` se borra en cascada
end $$;

-- ─── Acceso del alumno (DNI + PIN → token de sesión) ─────────────────────────
-- Recepción genera el PIN (6 números) y se lo da al alumno. Se ve UNA sola vez: en la base queda solo el hash.
-- Generar uno nuevo cierra todas las sesiones abiertas de ese alumno (sirve si perdió el celular).

-- ultimo_ingreso: null = PIN que nunca se usó. El relleno corre UNA sola vez (al crear la columna): si corriera en cada
-- ejecución de schema.sql, marcaría como «usados» los PINs nuevos sin usar. Las filas que ya existían cuentan como
-- USADAS: sus sesiones pueden haberse borrado (vencidas, máximo 5), así que «sin sesiones» no prueba que nunca entró.
-- Si se marcaran como «sin uso», el modo 'sin_uso' podría cambiarle el PIN a un socio activo y dejarlo afuera.
do $$
begin
  if not exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'alumno_acceso' and column_name = 'ultimo_ingreso') then
    alter table public.alumno_acceso add column ultimo_ingreso timestamptz;
    update public.alumno_acceso x
       set ultimo_ingreso = coalesce((select max(s.creada) from public.alumno_sesiones s where s.dni = x.dni), x.actualizado);
  end if;
end $$;
alter table public.alumno_acceso add column if not exists fallos_dia   integer not null default 0;   -- fallos en la ventana de 24 h
alter table public.alumno_acceso add column if not exists fallos_desde timestamptz;                  -- inicio de esa ventana

-- 6 números sin sesgo (rechazo) y sin el desborde de abs(-2^31). Interna: nadie la llama de afuera.
-- El personal ya no genera PINs: genera códigos de activación y el alumno crea su PIN.
drop function if exists public.alumno_generar_pin(text);
drop function if exists public.alumno_generar_pines(text[], text);
drop function if exists public.pin_al_azar();
drop function if exists public.alumnos_acceso();   -- cambia lo que devuelve

-- 8 números al azar, sin sesgo (descarta lo que no entra parejo en 10^8).
create or replace function public.codigo_al_azar() returns text
language plpgsql volatile set search_path = public as $$
declare v bigint;
begin
  loop
    v := ('x' || lpad(encode(extensions.gen_random_bytes(4), 'hex'), 16, '0'))::bit(64)::bigint;
    exit when v < 4200000000;            -- múltiplo de 100.000.000
  end loop;
  return lpad((v % 100000000)::text, 8, '0');
end $$;

-- PIN fácil de adivinar: todos iguales (111111), escalera (123456, 654321) o los últimos 6 números del DNI.
create or replace function public.pin_debil(p_pin text, p_dni text) returns boolean
language plpgsql immutable set search_path = public as $$
declare i integer; v_sube boolean := true; v_baja boolean := true;
begin
  if p_pin ~ '^(\d)\1{5}$' or p_pin = right(coalesce(p_dni, ''), 6) then return true; end if;
  for i in 2..6 loop
    v_sube := v_sube and substr(p_pin, i, 1)::int = (substr(p_pin, i - 1, 1)::int + 1) % 10;
    v_baja := v_baja and substr(p_pin, i, 1)::int = (substr(p_pin, i - 1, 1)::int + 9) % 10;
  end loop;
  return v_sube or v_baja;
end $$;

-- Uno solo (la ficha). Generar: quien puede dar altas. Darle un código a alguien que YA ACTIVÓ su cuenta (al usarlo se le
-- reemplaza el PIN y se cierran sus sesiones): solo el administrador. En la auditoría queda solo {masivo, reemplazo}.
create or replace function public.alumno_generar_codigo(p_dni text)
returns text
language plpgsql volatile security definer set search_path = public as $$
declare v_codigo text; v_ult timestamptz; v_tenia boolean;
begin
  if not puede_dar_altas() then raise exception 'No tenés permiso para generar códigos de activación'; end if;
  -- `for share`: una baja en curso espera, o esta función ve que ya está de baja.
  perform 1 from alumnos where dni = p_dni and baja is null for share;
  if not found then raise exception 'No se encontró el alumno'; end if;
  -- Filas bloqueadas primero: el chequeo de «ya activó» y el reemplazo ven lo mismo (cierra la carrera con una activación).
  select ultimo_ingreso into v_ult from alumno_acceso where dni = p_dni for update;
  if v_ult is not null and not es_admin() then
    raise exception 'Este alumno ya activó su cuenta: solo el administrador puede darle un código nuevo';
  end if;
  perform 1 from alumno_activacion where dni = p_dni and expira > now() for update;
  v_tenia := found;
  v_codigo := codigo_al_azar();
  insert into alumno_activacion (dni, codigo_hash, expira, intentos, creado)
  values (p_dni, extensions.crypt(v_codigo, extensions.gen_salt('bf', 8)), now() + interval '7 days', 0, now())
  on conflict (dni) do update set codigo_hash = excluded.codigo_hash, expira = excluded.expira, intentos = 0, creado = now();
  insert into auditoria (usuario, tabla, operacion, clave, despues)
  values (auth.uid(), 'alumno_activacion', 'NUEVO_CODIGO', p_dni,
          jsonb_build_object('masivo', false, 'reemplazo', v_tenia or v_ult is not null));
  return v_codigo;
end $$;

-- Varios a la vez. p_modo: 'nuevos'  → solo a quien no activó y no tiene un código vigente (no toca a nadie más).
--                         'sin_uso' → también reemplaza códigos vigentes sin usar: sirve para recuperar lotes cuya
--                                     respuesta se perdió (esos códigos nunca se vieron). Puede dar altas.
--                         'todos'   → también a quien ya activó (al usarlo se le reemplaza el PIN). Solo el administrador.
-- Máx. 100 por llamada (bcrypt ~10–20 ms c/u). Es UNA transacción: si se corta por error o timeout, no queda ningún código.
-- Las columnas de salida se llaman alumno_dni (y no dni) para no chocar en plpgsql con las de las tablas.
create or replace function public.alumno_generar_codigos(p_dnis text[], p_modo text default 'nuevos')
returns table (alumno_dni text, codigo text, estado text)   -- estado: 'nuevo' | 'reemplazado' | 'ya_tenia' | 'no_existe'
language plpgsql volatile security definer set search_path = public as $$
declare v_dni text; v_codigo text; v_activo boolean; v_pendiente boolean; v_fila boolean;
begin
  if not puede_dar_altas() then raise exception 'No tenés permiso para generar códigos de activación'; end if;
  if p_modo is null or p_modo not in ('nuevos', 'sin_uso', 'todos') then raise exception 'Modo inválido'; end if;
  if p_modo = 'todos' and not es_admin() then raise exception 'Solo el administrador puede darle un código a quien ya activó'; end if;
  if p_dnis is null or cardinality(p_dnis) = 0 then raise exception 'Elegí al menos un alumno'; end if;
  if cardinality(p_dnis) > 100 then raise exception 'Como máximo 100 alumnos por vez'; end if;
  for v_dni in select distinct d from unnest(p_dnis) d where d is not null loop
    perform 1 from alumnos a where a.dni = v_dni and a.baja is null for share;
    if not found then
      alumno_dni := v_dni; codigo := null; estado := 'no_existe'; return next; continue;
    end if;
    v_activo := exists (select 1 from alumno_acceso x where x.dni = v_dni and x.ultimo_ingreso is not null);
    select c.expira > now() into v_pendiente from alumno_activacion c where c.dni = v_dni for update;
    v_fila := found;
    v_pendiente := coalesce(v_pendiente, false);
    if (p_modo = 'nuevos' and (v_activo or v_pendiente)) or (p_modo = 'sin_uso' and v_activo) then
      alumno_dni := v_dni; codigo := null; estado := 'ya_tenia'; return next; continue;
    end if;
    v_codigo := codigo_al_azar();
    if not v_fila then
      -- Insert que no pisa a otro creado en paralelo (el código ya entregado sigue sirviendo).
      insert into alumno_activacion as c (dni, codigo_hash, expira)
      values (v_dni, extensions.crypt(v_codigo, extensions.gen_salt('bf', 8)), now() + interval '7 days')
      on conflict (dni) do nothing;
      if not found then alumno_dni := v_dni; codigo := null; estado := 'ya_tenia'; return next; continue; end if;
    else
      update alumno_activacion c set codigo_hash = extensions.crypt(v_codigo, extensions.gen_salt('bf', 8)),
             expira = now() + interval '7 days', intentos = 0, creado = now()
       where c.dni = v_dni;
    end if;
    insert into auditoria (usuario, tabla, operacion, clave, despues)
    values (auth.uid(), 'alumno_activacion', 'NUEVO_CODIGO', v_dni,
            jsonb_build_object('masivo', true, 'reemplazo', v_pendiente or v_activo));
    alumno_dni := v_dni; codigo := v_codigo;
    estado := case when v_pendiente or v_activo then 'reemplazado' else 'nuevo' end; return next;
  end loop;
end $$;

-- Quién activó (tiene PIN), cuándo entró por última vez, si hoy está bloqueado y hasta cuándo vale su código pendiente.
-- Nunca devuelve hashes.
create or replace function public.alumnos_acceso()
returns table (alumno_dni text, tiene_pin boolean, desde timestamptz, ultimo_ingreso timestamptz, bloqueado boolean,
               codigo_vence timestamptz)
language sql stable security definer set search_path = public as $$
  select coalesce(x.dni, c.dni), x.dni is not null, x.actualizado, x.ultimo_ingreso, coalesce(x.bloqueado_hasta > now(), false),
         case when c.expira > now() then c.expira end
    from alumno_acceso x full join alumno_activacion c on c.dni = x.dni
   where es_personal()
$$;

-- Ingreso del alumno. Respuestas: {ok:true, token} | {ok:false, motivo: 'credenciales' | 'bloqueado' | 'ocupado'}.
-- No dice si el DNI existe. Freno global: 60 fallos entre todos en 10 min (techo de 8.640 intentos por día). Cuenta solo
-- fallos: los ingresos correctos nunca lo disparan. Con el freno activo cada DNI existente SIN fallos en sus últimas 24 h
-- conserva UN intento (si falla responde 'ocupado' y ya queda con fallos); un DNI inexistente o con fallos recientes
-- responde 'ocupado' sin mirar el PIN (y gastando un bcrypt, para que no delate si existe). Todo fallo, también con el
-- freno activo, suma al freno: quien lo ataca lo sostiene, pero el socio que acierta a la primera sigue entrando.
-- Por DNI, progresivo y con ventana de 24 h que arranca en el primer fallo: cada 5 fallos seguidos → 15 min; desde el
-- fallo 10 de la ventana → 1 h por cada fallo; desde el 15 → 24 h (techo: unos 15 intentos por día por DNI).
-- Un ingreso correcto reinicia todo. Un DNI bloqueado devuelve 'bloqueado' sin sumar fallos.
create or replace function public.alumno_ingresar(p_dni text, p_pin text)
returns json
language plpgsql volatile security definer set search_path = public as $$
declare
  c_global constant integer := 60;
  v alumno_acceso;
  v_token text;
  v_ok boolean;
  v_existe boolean;
  v_freno boolean;
  v_omitir boolean;
  v_fallos integer;
  v_desde timestamptz;
  v_bloqueo interval;
begin
  if coalesce(p_dni, '') !~ '^\d{7,8}$' or coalesce(p_pin, '') !~ '^\d{6}$' then
    return json_build_object('ok', false, 'motivo', 'credenciales');
  end if;
  v_freno := (select coalesce(sum(n), 0) from acceso_fallos where minuto > now() - interval '10 minutes') >= c_global;

  select * into v from alumno_acceso where dni = p_dni for update;
  v_existe := found;
  -- Con el freno activo no se prueba el PIN de un DNI inexistente ni de uno con fallos en su ventana de 24 h.
  v_omitir := v_freno and (not v_existe or coalesce(v.fallos_desde >= now() - interval '24 hours', false));
  if v_existe and not v_omitir and v.bloqueado_hasta > now() then
    return json_build_object('ok', false, 'motivo', 'bloqueado');
  end if;
  -- Si no se prueba el PIN o el DNI no existe se calcula igual un bcrypt: la respuesta tarda lo mismo y no delata nada.
  v_ok := v_existe and not v_omitir and v.pin_hash = extensions.crypt(p_pin, v.pin_hash);
  if v_omitir or not v_existe then perform extensions.crypt(p_pin, extensions.gen_salt('bf', 8)); end if;

  if not v_ok then
    insert into acceso_fallos (minuto, n) values (date_trunc('minute', now()), 1)
    on conflict (minuto) do update set n = acceso_fallos.n + 1;
    delete from acceso_fallos where minuto < now() - interval '1 hour';
    if v_existe and not v_omitir then
      if v.fallos_desde is null or v.fallos_desde < now() - interval '24 hours' then
        v_fallos := 1; v_desde := now();                    -- ventana nueva
      else
        v_fallos := v.fallos_dia + 1; v_desde := v.fallos_desde;
      end if;
      v_bloqueo := case when v_fallos >= 15 then interval '24 hours'
                        when v_fallos >= 10 then interval '1 hour'
                        when v.intentos + 1 >= 5 then interval '15 minutes' end;
      update alumno_acceso
         set intentos        = case when v_bloqueo is not null then 0 else v.intentos + 1 end,
             fallos_dia      = v_fallos,
             fallos_desde    = v_desde,
             bloqueado_hasta = case when v_bloqueo is not null then now() + v_bloqueo else bloqueado_hasta end
       where dni = p_dni;
    end if;
    return json_build_object('ok', false, 'motivo', case when v_freno then 'ocupado' else 'credenciales' end);
  end if;

  update alumno_acceso
     set intentos = 0, bloqueado_hasta = null, fallos_dia = 0, fallos_desde = null, ultimo_ingreso = now()
   where dni = p_dni;
  v_token := encode(extensions.gen_random_bytes(32), 'hex');
  insert into alumno_sesiones (token_hash, dni, expira)
  values (encode(extensions.digest(v_token, 'sha256'), 'hex'), p_dni, now() + interval '90 days');
  -- Limpieza: sesiones vencidas, y como mucho 5 abiertas por alumno (se cierran las más viejas).
  delete from alumno_sesiones where dni = p_dni and (expira < now() or token_hash in (
    select token_hash from alumno_sesiones where dni = p_dni order by creada desc offset 5));
  return json_build_object('ok', true, 'token', v_token);
end $$;

-- Activación de la cuenta: DNI + código de recepción + el PIN que elige el alumno. Respuestas: {ok:true, token} |
-- {ok:false, motivo: 'codigo' | 'pin_debil' | 'ocupado'}. No dice si el DNI existe ni si el código venció. Mismo freno global
-- que alumno_ingresar (suma a acceso_fallos). Cada código aguanta 5 fallos: al quinto se borra y hay que pedir otro.
-- Al activar: el PIN reemplaza al anterior (si había), se cierran las sesiones abiertas y el código deja de existir.
create or replace function public.alumno_activar(p_dni text, p_codigo text, p_pin text)
returns json
language plpgsql volatile security definer set search_path = public as $$
declare
  c_global constant integer := 60;
  v alumno_activacion;
  v_existe boolean;
  v_freno boolean;
  v_omitir boolean;
  v_ok boolean;
  v_token text;
begin
  if coalesce(p_dni, '') !~ '^\d{7,8}$' or coalesce(p_codigo, '') !~ '^\d{8}$' or coalesce(p_pin, '') !~ '^\d{6}$' then
    return json_build_object('ok', false, 'motivo', 'codigo');
  end if;
  -- Antes de mirar el código: no dice nada de la cuenta.
  if pin_debil(p_pin, p_dni) then return json_build_object('ok', false, 'motivo', 'pin_debil'); end if;
  v_freno := (select coalesce(sum(n), 0) from acceso_fallos where minuto > now() - interval '10 minutes') >= c_global;

  select * into v from alumno_activacion where dni = p_dni for update;
  v_existe := found and v.expira > now();
  -- Con el freno activo solo se prueba un código vigente que todavía no tuvo fallos.
  v_omitir := v_freno and (not v_existe or v.intentos > 0);
  v_ok := v_existe and not v_omitir and v.codigo_hash = extensions.crypt(p_codigo, v.codigo_hash);
  -- Sin código que probar se calcula igual un bcrypt: la respuesta tarda lo mismo y no delata nada.
  if v_omitir or not v_existe then perform extensions.crypt(p_codigo, extensions.gen_salt('bf', 8)); end if;

  if not v_ok then
    insert into acceso_fallos (minuto, n) values (date_trunc('minute', now()), 1)
    on conflict (minuto) do update set n = acceso_fallos.n + 1;
    delete from acceso_fallos where minuto < now() - interval '1 hour';
    if v_existe and not v_omitir then
      if v.intentos + 1 >= 5 then delete from alumno_activacion where dni = p_dni;
      else update alumno_activacion set intentos = v.intentos + 1 where dni = p_dni; end if;
    end if;
    return json_build_object('ok', false, 'motivo', case when v_freno then 'ocupado' else 'codigo' end);
  end if;

  insert into alumno_acceso (dni, pin_hash, intentos, bloqueado_hasta, actualizado, ultimo_ingreso, fallos_dia, fallos_desde)
  values (p_dni, extensions.crypt(p_pin, extensions.gen_salt('bf', 8)), 0, null, now(), now(), 0, null)
  on conflict (dni) do update set pin_hash = excluded.pin_hash, intentos = 0, bloqueado_hasta = null, actualizado = now(),
    ultimo_ingreso = now(), fallos_dia = 0, fallos_desde = null;
  delete from alumno_activacion where dni = p_dni;
  delete from alumno_sesiones where dni = p_dni;
  insert into auditoria (usuario, tabla, operacion, clave) values (null, 'alumno_acceso', 'ACTIVACION', p_dni);

  v_token := encode(extensions.gen_random_bytes(32), 'hex');
  insert into alumno_sesiones (token_hash, dni, expira)
  values (encode(extensions.digest(v_token, 'sha256'), 'hex'), p_dni, now() + interval '90 days');
  return json_build_object('ok', true, 'token', v_token);
end $$;

-- «Olvidó su PIN»: reinicia el acceso del alumno. Borra su PIN, cierra sus sesiones y le genera un código nuevo: la cuenta vuelve
-- a «sin activar» y el alumno crea otro PIN con ese código. Solo el administrador (deja al alumno afuera hasta que lo use).
create or replace function public.alumno_reiniciar_acceso(p_dni text)
returns text
language plpgsql volatile security definer set search_path = public as $$
declare v_codigo text;
begin
  if not es_admin() then raise exception 'Solo el administrador puede reiniciar el acceso de un alumno'; end if;
  perform 1 from alumnos where dni = p_dni and baja is null for update;
  if not found then raise exception 'No se encontró el alumno'; end if;
  delete from alumno_acceso where dni = p_dni;
  delete from alumno_sesiones where dni = p_dni;
  v_codigo := codigo_al_azar();
  insert into alumno_activacion (dni, codigo_hash, expira, intentos, creado)
  values (p_dni, extensions.crypt(v_codigo, extensions.gen_salt('bf', 8)), now() + interval '7 days', 0, now())
  on conflict (dni) do update set codigo_hash = excluded.codigo_hash, expira = excluded.expira, intentos = 0, creado = now();
  insert into auditoria (usuario, tabla, operacion, clave) values (auth.uid(), 'alumno_acceso', 'REINICIO_ACCESO', p_dni);
  return v_codigo;
end $$;

-- Recepción destraba a un socio bloqueado (el costo del bloqueo de 24 h). No cambia el PIN. Queda auditado.
create or replace function public.alumno_desbloquear(p_dni text) returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  if not puede_dar_altas() then raise exception 'No tenés permiso para desbloquear alumnos'; end if;
  update alumno_acceso set intentos = 0, bloqueado_hasta = null, fallos_dia = 0, fallos_desde = null where dni = p_dni;
  if not found then raise exception 'Ese alumno no tiene PIN'; end if;
  insert into auditoria (usuario, tabla, operacion, clave) values (auth.uid(), 'alumno_acceso', 'DESBLOQUEO', p_dni);
end $$;

-- ─── Baja y borrado de alumnos (quien puede dar altas) ──────────────────────
-- Baja: se conserva todo (ficha, historial, pagos, cobros y deudas) y se corta el acceso: PIN, código pendiente, sesiones
-- y rutina asignada. Al reactivarlo hay que darle un código de activación nuevo.
create or replace function public.alumno_dar_de_baja(p_dni text) returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  if not puede_dar_altas() then raise exception 'No tenés permiso para dar de baja alumnos'; end if;
  update alumnos set baja = now(), rutina_id = null where dni = p_dni and baja is null;
  if not found then raise exception 'No se encontró el alumno o ya está dado de baja'; end if;
  delete from alumno_sesiones where dni = p_dni;
  delete from alumno_acceso where dni = p_dni;
  delete from alumno_activacion where dni = p_dni;
end $$;

create or replace function public.alumno_reactivar(p_dni text) returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  if not puede_dar_altas() then raise exception 'No tenés permiso para reactivar alumnos'; end if;
  update alumnos set baja = null where dni = p_dni and baja is not null;
  if not found then raise exception 'No se encontró un alumno dado de baja con ese DNI'; end if;
end $$;

-- Borrado definitivo: se van la ficha, sus rutinas, entrenamientos, ingresos y acceso (lo que cuelga de `alumnos` cae en
-- cascada). La plata NO se toca: antes de borrar, sus cobros y pagos quedan sin DNI, así las cajas y los ingresos no cambian.
-- Lo que debiera deja de figurar en Pendientes. El registro de cambios (auditoria) conserva lo anotado.
-- Devuelve los archivos (foto y comprobantes) que quedaron sin dueño: la app los elimina del almacenamiento.
drop function if exists public.alumno_borrar(text);
create function public.alumno_borrar(p_dni text) returns json
language plpgsql volatile security definer set search_path = public as $$
declare v_foto text; v_comprobantes text[];
begin
  if not puede_dar_altas() then raise exception 'No tenés permiso para borrar alumnos'; end if;
  -- Bloqueado primero (mismo orden que cobrar): un cobro en curso termina antes y también queda sin DNI.
  select foto into v_foto from alumnos where dni = p_dni for update;
  if not found then raise exception 'No se encontró el alumno'; end if;
  -- Los comprobantes tienen nombre y datos bancarios: se van con el alumno. El cobro queda, sin nombre.
  select coalesce(array_agg(comprobante), '{}') into v_comprobantes from cobros where dni = p_dni and comprobante is not null;
  update pagos set dni = null where dni = p_dni;
  update cobros set dni = null, comprobante = null where dni = p_dni;
  delete from ingresos where dni = p_dni;
  delete from alumnos where dni = p_dni;
  return json_build_object(
    'fotos', case when v_foto is null then '{}'::text[] else array[v_foto] end,
    'comprobantes', v_comprobantes
  );
end $$;

-- DNI dueño de un token vigente (null si no existe o venció). Interna: nadie la llama de afuera.
create or replace function public.alumno_dni(p_token text)
returns text
language sql stable security definer set search_path = public as $$
  select s.dni from alumno_sesiones s
  where s.token_hash = encode(extensions.digest(coalesce(p_token, ''), 'sha256'), 'hex') and s.expira > now()
$$;

-- Igual que alumno_dni, pero corta con un error si la sesión no vale (para las funciones que escriben).
create or replace function public.alumno_dni_o_error(p_token text)
returns text
language plpgsql stable security definer set search_path = public as $$
declare v_dni text := alumno_dni(p_token);
begin
  if v_dni is null then raise exception 'Tu sesión venció: volvé a ingresar con tu DNI y PIN'; end if;
  return v_dni;
end $$;

-- Cierra la sesión del alumno en este dispositivo.
create or replace function public.alumno_salir(p_token text)
returns void
language sql volatile security definer set search_path = public as $$
  delete from alumno_sesiones where token_hash = encode(extensions.digest(coalesce(p_token, ''), 'sha256'), 'hex')
$$;

-- ─── Funciones públicas (puerta y app del alumno) ───────────────────────────
-- Puerta: anota el ingreso y devuelve lo mínimo para mostrar en pantalla.
-- Solo desde una cuenta de puerta o del personal (la clave pública ya no puede), y como mucho 60 ingresos por minuto
-- por cuenta: nadie puede sacar la lista de alumnos probando DNIs ni llenar la tabla de ingresos falsos.
create or replace function public.puerta_ingreso(p_dni text)
returns json
language plpgsql security definer set search_path = public as $$
declare a alumnos; d integer; r text; v_dni text := left(regexp_replace(coalesce(p_dni, ''), '\D', '', 'g'), 8);
begin
  if not (es_puerta() or es_personal()) then raise exception 'Esta pantalla necesita la cuenta de la puerta: ingresá desde /acceso'; end if;
  if (select count(*) from ingresos where registrado_por = auth.uid() and fecha > now() - interval '1 minute') >= 60 then
    raise exception 'Demasiados ingresos seguidos: esperá un minuto';
  end if;
  if v_dni !~ '^\d{7,8}$' then
    insert into ingresos (dni, resultado, registrado_por) values (v_dni, 'no_registrado', auth.uid());
    return json_build_object('resultado', 'no_registrado', 'dni', v_dni);
  end if;
  select * into a from alumnos where dni = v_dni and baja is null;
  if not found then
    insert into ingresos (dni, resultado, registrado_por) values (v_dni, 'no_registrado', auth.uid());
    return json_build_object('resultado', 'no_registrado', 'dni', v_dni);
  end if;
  d := a.vence - hoy_gimnasio();
  r := case when d >= 0 then 'permitido' else 'rechazado' end;
  insert into ingresos (dni, resultado, registrado_por) values (v_dni, r, auth.uid());
  return json_build_object(
    'resultado', r, 'dni', a.dni, 'nombre', a.nombre_completo, 'dias', abs(d), 'foto', a.foto,
    'plan', (select nombre from planes where id = a.plan), 'vence', a.vence
  );
end $$;

-- Las funciones del alumno ahora reciben el token de sesión (p_token) en vez del DNI. Se borran las versiones viejas:
-- una app vieja que mande el DNI recibe "función no encontrada" en vez de los datos.
drop function if exists public.alumno_datos(text);
drop function if exists public.alumno_guardar_entrenamiento(text, jsonb);
drop function if exists public.alumno_guardar_rutina(text, jsonb);
drop function if exists public.alumno_borrar_rutina(text, uuid);
drop function if exists public.alumno_guardar_ajustes(text, jsonb);
drop function if exists public.asistente_consumir(text);

-- App del alumno: SOLO sus datos y sin montos. Devuelve null si el token no vale (sesión vencida o cerrada).
create or replace function public.alumno_datos(p_token text)
returns json
language sql stable security definer set search_path = public as $$
  select case when a.dni is null then null else json_build_object(
    'dni', a.dni,
    'nombre', a.nombre,
    'apellido', a.apellido,
    'plan', a.plan,
    'plan_nombre', p.corto,
    'vence', a.vence,
    -- La rutina asignada por el profe se ve 12 horas desde que se asignó.
    'rutina', (select json_build_object('id', r.id, 'titulo', r.titulo, 'ejercicios', r.ejercicios,
                                         'nivel', coalesce(to_jsonb(r.nivel), r.plan -> 'nivel'))
               from rutinas r where r.id = a.rutina_id and a.rutina_asignada_en > now() - interval '12 hours'),
    'entrenamientos', coalesce((
      select json_agg(json_build_object('id', e.id, 'rutina_id', e.rutina_id, 'titulo', e.titulo, 'fecha', e.fecha,
                                        'series', e.series, 'volumen', e.volumen, 'minutos', e.minutos, 'ejercicios', e.ejercicios)
                      order by e.fecha desc)
      from entrenamientos e where e.dni = a.dni and e.fecha >= now() - interval '31 days'), '[]'::json),
    'mis_rutinas', coalesce((
      select json_agg(json_build_object('id', m.id, 'titulo', m.titulo, 'ejercicios', m.ejercicios, 'plan', m.plan) order by m.creada)
      from rutinas_alumno m where m.dni = a.dni), '[]'::json),
    'ajustes', (select json_build_object('unidad', j.unidad, 'descanso', j.descanso, 'edad', j.edad, 'peso', j.peso,
                                         'altura', j.altura, 'sexo', j.sexo,
                                         'sonido', j.sonido, 'vibracion', j.vibracion, 'pantalla', j.pantalla,
                                         'descanso_modo', j.descanso_modo)
                from alumno_ajustes j where j.dni = a.dni)
  ) end
  from (select 1) x
  left join alumnos a on a.dni = alumno_dni(p_token)
  left join planes p on p.id = a.plan
$$;

-- App del alumno: la sesión de hoy según el plan semanal publicado y su género (el que cargó en Ajustes).
-- Sin género cargado recibe la sesión de «todos». Devuelve null si no hay plan.
create or replace function public.alumno_plan_hoy(p_token text)
returns json
language plpgsql stable security definer set search_path = public as $$
declare
  v_dni   text := alumno_dni_o_error(p_token);
  v_hoy   date := hoy_gimnasio();
  v_idx   int := extract(isodow from v_hoy)::int - 1;
  v_lunes date := v_hoy - (extract(isodow from v_hoy)::int - 1);
  v_dias  jsonb;
  v_dia   jsonb;
  v_sexo  text;
  v_ses   jsonb;
  v_rid   uuid;
  v_res   json;
begin
  select publicado into v_dias from plan_semanal where semana = v_lunes and publicado is not null;
  if v_dias is null then
    select publicado into v_dias from plan_semanal
    where semana < v_lunes and repetir and publicado is not null order by semana desc limit 1;
  end if;
  if v_dias is null then return null; end if;
  v_dia := v_dias -> v_idx;
  if v_dia is null then return null; end if;
  if v_dia ->> 'modo' in ('descanso', 'cerrado') then
    return json_build_object('modo', v_dia ->> 'modo', 'dia_semana', v_idx);
  end if;
  select sexo into v_sexo from alumno_ajustes where dni = v_dni;
  v_ses := case when v_dia ->> 'modo' = 'genero' and v_sexo = 'masculino' then v_dia -> 'h'
                when v_dia ->> 'modo' = 'genero' and v_sexo = 'femenino'  then v_dia -> 'm'
                else v_dia -> 'todos' end;
  if v_ses is null or jsonb_typeof(v_ses) <> 'object' then
    return json_build_object('modo', 'vacio', 'dia_semana', v_idx);
  end if;
  begin
    v_rid := (v_ses ->> 'rutina')::uuid;
  exception when invalid_text_representation then
    return json_build_object('modo', 'vacio', 'dia_semana', v_idx);
  end;
  select json_build_object('modo', 'sesion', 'dia_semana', v_idx, 'dia', coalesce((v_ses ->> 'dia')::int, 0),
           'rutina', json_build_object('id', r.id, 'titulo', r.titulo, 'ejercicios', r.ejercicios, 'plan', r.plan, 'nivel', r.nivel))
    into v_res from rutinas r where r.id = v_rid;
  return coalesce(v_res, json_build_object('modo', 'vacio', 'dia_semana', v_idx));
end $$;

-- App del alumno: guarda un entrenamiento terminado (con límites de tamaño y como mucho 10 por día).
-- `ejercicios`: [{nombre, series: [[reps, kg], ...]}]; cualquier otra forma se rechaza (el panel del personal lee estas filas).
-- Hasta 120 ejercicios y 60000 letras: 120 ejercicios con 20 series cada uno ocupan unas 45000.
-- `fin` (hora en que terminó, para lo que se guarda tarde por falta de red) vale entre hace 7 días y dentro de 5 minutos.
-- Si llega el `id` que generó la app, un reintento repetido no duplica el registro.
create or replace function public.alumno_guardar_entrenamiento(p_token text, p_entrenamiento jsonb)
returns void
language plpgsql security definer set search_path = public as $$
declare
  p_dni text := alumno_dni_o_error(p_token);
  v_ej jsonb := coalesce(p_entrenamiento -> 'ejercicios', '[]'::jsonb);
  v_id uuid;
  v_fin timestamptz;
  v_fecha timestamptz := now();
begin
  perform pg_advisory_xact_lock(hashtext(p_dni));   -- pedidos en paralelo no se saltan el tope
  begin
    v_id := nullif(p_entrenamiento ->> 'id', '')::uuid;
  exception when invalid_text_representation then
    v_id := null;
  end;
  if v_id is not null and exists (select 1 from entrenamientos where id = v_id) then return; end if;   -- reintento
  if jsonb_typeof(v_ej) <> 'array' or jsonb_array_length(v_ej) > 120 or length(p_entrenamiento::text) > 60000 then
    raise exception 'Entrenamiento inválido';
  end if;
  if exists (select 1 from jsonb_array_elements(v_ej) e
             where jsonb_typeof(e) <> 'object'
                or jsonb_typeof(e -> 'nombre') is distinct from 'string'
                or jsonb_typeof(e -> 'series') is distinct from 'array') then
    raise exception 'Entrenamiento inválido';
  end if;
  -- Cada serie es [reps, kg]; `null` se admite porque las apps viejas lo mandan cuando falta el dato. Va con `case` para no medir ni leer algo que no sea un array.
  if exists (select 1 from jsonb_array_elements(v_ej) e, jsonb_array_elements(e -> 'series') s
             where case when jsonb_typeof(s) <> 'array' then true
                        when jsonb_array_length(s) <> 2 then true
                        else jsonb_typeof(s -> 0) not in ('number', 'null') or jsonb_typeof(s -> 1) not in ('number', 'null') end) then
    raise exception 'Entrenamiento inválido';
  end if;
  begin
    v_fin := (p_entrenamiento ->> 'fin')::timestamptz;
  exception when others then
    v_fin := null;
  end;
  if v_fin between now() - interval '7 days' and now() + interval '5 minutes' then v_fecha := v_fin; end if;
  -- El tope se cuenta alrededor de esa fecha: fechar hacia atrás no lo saltea.
  if (select count(*) from entrenamientos
      where dni = p_dni and fecha > v_fecha - interval '1 day' and fecha < v_fecha + interval '1 day') >= 10 then
    raise exception 'Ya guardaste 10 entrenamientos hoy: probá mañana';
  end if;
  insert into entrenamientos (id, dni, fecha, rutina_id, titulo, series, volumen, minutos, ejercicios)
  values (
    coalesce(v_id, gen_random_uuid()),
    p_dni,
    v_fecha,
    nullif(p_entrenamiento ->> 'rutina_id', '')::uuid,
    left(coalesce(p_entrenamiento ->> 'titulo', 'Entrenamiento'), 80),
    least(greatest(coalesce((p_entrenamiento ->> 'series')::int, 0), 0), 300),
    least(greatest(coalesce((p_entrenamiento ->> 'volumen')::numeric, 0), 0), 1000000),
    least(greatest(coalesce((p_entrenamiento ->> 'minutos')::int, 1), 1), 600),
    v_ej
  )
  on conflict (id) do nothing;
end $$;

-- App del alumno: crea o actualiza una de SUS rutinas (máximo 8, sin fotos).
-- Lista simple: hasta 30 ejercicios. Por días y bloques (`plan`): `ejercicios` es el Día 1 (hasta 120 filas) y el plan entero va aparte.
create or replace function public.alumno_guardar_rutina(p_token text, p_rutina jsonb)
returns void
language plpgsql security definer set search_path = public as $$
declare
  p_dni text := alumno_dni_o_error(p_token);
  v_id uuid;
  v_titulo text := btrim(coalesce(p_rutina ->> 'titulo', ''));
  v_ej jsonb := coalesce(p_rutina -> 'ejercicios', '[]'::jsonb);
  v_plan jsonb := nullif(p_rutina -> 'plan', 'null'::jsonb);
  v_max integer := case when v_plan is null then 30 else 120 end;
begin
  perform pg_advisory_xact_lock(hashtext(p_dni));   -- pedidos en paralelo no se saltan el tope de 8
  begin
    v_id := (p_rutina ->> 'id')::uuid;
  exception when others then
    v_id := null;
  end;
  if v_id is null then raise exception 'Rutina inválida'; end if;
  if v_titulo = '' or length(v_titulo) > 80 then raise exception 'La rutina necesita un nombre (hasta 80 letras)'; end if;
  if v_plan is not null and (jsonb_typeof(v_plan) <> 'object' or jsonb_typeof(v_plan -> 'dias') is distinct from 'array'
                             or jsonb_array_length(v_plan -> 'dias') not between 1 and 7) then
    raise exception 'Rutina inválida';
  end if;
  if length(coalesce(v_plan::text, '')) > 80000 or length(v_ej::text) > 40000 then
    raise exception 'La rutina es demasiado larga';
  end if;
  if jsonb_typeof(v_ej) <> 'array' or jsonb_array_length(v_ej) not between 1 and v_max then
    raise exception 'La rutina debe tener entre 1 y % ejercicios', v_max;
  end if;
  -- Sin fotos: las fotos de las máquinas las sube solo el personal.
  select coalesce(jsonb_agg(e - 'fotos'), '[]'::jsonb) into v_ej from jsonb_array_elements(v_ej) e;
  if exists (select 1 from rutinas_alumno where id = v_id and dni <> p_dni) then raise exception 'Rutina inválida'; end if;
  if not exists (select 1 from rutinas_alumno where id = v_id)
     and (select count(*) from rutinas_alumno where dni = p_dni) >= 8 then
    raise exception 'Ya tenés 8 rutinas propias: borrá una para crear otra';
  end if;
  insert into rutinas_alumno (id, dni, titulo, ejercicios, plan) values (v_id, p_dni, v_titulo, v_ej, v_plan)
  on conflict (id) do update set titulo = excluded.titulo, ejercicios = excluded.ejercicios, plan = excluded.plan;
end $$;

-- App del alumno: borra una de SUS rutinas.
create or replace function public.alumno_borrar_rutina(p_token text, p_id uuid)
returns void
language sql security definer set search_path = public as $$
  delete from rutinas_alumno where id = p_id and dni = alumno_dni_o_error(p_token)
$$;

-- App del alumno: guarda sus ajustes y datos personales (los vacíos quedan sin dato; los fuera de rango dan error).
create or replace function public.alumno_guardar_ajustes(p_token text, p_ajustes jsonb)
returns void
language plpgsql security definer set search_path = public as $$
declare
  p_dni text := alumno_dni_o_error(p_token);
  v_unidad text := coalesce(nullif(p_ajustes ->> 'unidad', ''), 'kg');
  v_sexo text := nullif(p_ajustes ->> 'sexo', '');
  v_modo text := nullif(p_ajustes ->> 'descanso_modo', '');
begin
  if v_unidad not in ('kg', 'lb') then raise exception 'Unidad inválida'; end if;
  if v_sexo is not null and v_sexo not in ('masculino', 'femenino', 'otro', 'no_dice') then raise exception 'Dato inválido'; end if;
  if v_modo is not null and v_modo not in ('completa', 'barra') then raise exception 'Dato inválido'; end if;
  -- Sin la clave: al crear la fila va el valor por defecto; al actualizar se conserva el que ya estaba.
  insert into alumno_ajustes (dni, unidad, descanso, edad, peso, altura, sexo, sonido, vibracion, pantalla, descanso_modo) values (
    p_dni, v_unidad,
    nullif(p_ajustes ->> 'descanso', '')::integer,
    nullif(p_ajustes ->> 'edad', '')::integer,
    nullif(p_ajustes ->> 'peso', '')::numeric,
    nullif(p_ajustes ->> 'altura', '')::integer,
    v_sexo,
    coalesce(nullif(p_ajustes ->> 'sonido', '')::boolean, true),
    coalesce(nullif(p_ajustes ->> 'vibracion', '')::boolean, true),
    coalesce(nullif(p_ajustes ->> 'pantalla', '')::boolean, true),
    coalesce(v_modo, 'completa')
  )
  on conflict (dni) do update set unidad = excluded.unidad, descanso = excluded.descanso, edad = excluded.edad,
    peso = excluded.peso, altura = excluded.altura, sexo = excluded.sexo,
    sonido = coalesce(nullif(p_ajustes ->> 'sonido', '')::boolean, alumno_ajustes.sonido),
    vibracion = coalesce(nullif(p_ajustes ->> 'vibracion', '')::boolean, alumno_ajustes.vibracion),
    pantalla = coalesce(nullif(p_ajustes ->> 'pantalla', '')::boolean, alumno_ajustes.pantalla),
    descanso_modo = coalesce(v_modo, alumno_ajustes.descanso_modo);
exception when check_violation or invalid_text_representation or numeric_value_out_of_range then
  raise exception 'Revisá los datos: hay un valor fuera de rango';
end $$;

-- Personal: datos personales y ajustes de un alumno (para la ficha). null si el alumno no cargó nada.
create or replace function public.alumno_perfil(p_dni text)
returns json
language sql stable security definer set search_path = public as $$
  select case when es_personal() then
    (select json_build_object('unidad', j.unidad, 'descanso', j.descanso, 'edad', j.edad, 'peso', j.peso, 'altura', j.altura, 'sexo', j.sexo)
     from alumno_ajustes j where j.dni = p_dni)
  end
$$;

-- Actividad en el gimnasio: quién está entrenando ahora.
-- Cuenta a cada persona que pasó por la puerta (ingreso permitido) hace menos de 1 h 45 min y que todavía no terminó
-- ningún entrenamiento desde que entró: al terminar la rutina deja de contar enseguida, y si no la termina, se descuenta a la 1 h 45.
create or replace function public.gimnasio_activos()
returns table (dni text, nombre text, desde timestamptz)
language sql stable security definer set search_path = public as $$
  select i.dni, a.nombre_completo, i.desde
  from (select g.dni, max(g.fecha) as desde from ingresos g
        where g.resultado = 'permitido' and g.fecha > now() - interval '105 minutes' group by g.dni) i
  join alumnos a on a.dni = i.dni and a.baja is null
  where not exists (select 1 from entrenamientos e where e.dni = i.dni and e.fecha >= i.desde)
$$;

-- Para todos (alumnos y personal): SOLO la cantidad, sin nombres.
create or replace function public.gimnasio_actividad()
returns integer
language sql stable security definer set search_path = public as $$
  select count(*)::integer from gimnasio_activos()
$$;

-- Personal: la lista con nombres y la hora de entrada.
create or replace function public.gimnasio_quienes()
returns json
language sql stable security definer set search_path = public as $$
  select case when es_personal() then
    (select coalesce(json_agg(json_build_object('dni', q.dni, 'nombre', q.nombre, 'desde', q.desde) order by q.desde desc), '[]'::json)
     from gimnasio_activos() q)
  end
$$;

-- Asistente virtual del alumno: tope de mensajes para cuidar el crédito de la IA.
-- La función de Vercel (api/asistente.ts) llama a asistente_consumir antes de cada respuesta.
--   · 20 mensajes por alumno por día  ·  1500 mensajes por día entre todos (se cambian abajo).
-- La tabla no tiene reglas de acceso: solo se toca con esta función.
create table if not exists public.asistente_uso (
  dia date not null,
  dni text not null references public.alumnos (dni) on delete cascade,
  n   integer not null default 0,
  primary key (dia, dni)
);
alter table public.asistente_uso enable row level security;
revoke all on public.asistente_uso from anon, authenticated;

-- Pide el token del alumno (no el DNI): para gastar el tope de otros hay que tener sus sesiones.
create or replace function public.asistente_consumir(p_token text)
returns json
language plpgsql security definer set search_path = public as $$
declare
  v_hoy date := hoy_gimnasio();
  v_n integer;
  p_dni text := alumno_dni(p_token);
begin
  if p_dni is null then return json_build_object('ok', false, 'motivo', 'sesion'); end if;
  delete from asistente_uso where dia < v_hoy - 7;
  if (select coalesce(sum(n), 0) from asistente_uso where dia = v_hoy) >= 1500 then
    return json_build_object('ok', false, 'motivo', 'global');
  end if;
  insert into asistente_uso (dia, dni, n) values (v_hoy, p_dni, 1)
  on conflict (dia, dni) do update set n = asistente_uso.n + 1 where asistente_uso.n < 20
  returning n into v_n;
  if v_n is null then return json_build_object('ok', false, 'motivo', 'alumno'); end if;
  return json_build_object('ok', true, 'restantes', 20 - v_n);
end $$;

-- Herramientas del asistente (solo lectura): récords, historial y resumen del alumno, calculados acá y no por el modelo.
-- Todas piden el token del alumno (nunca el DNI) y devuelven SOLO sus datos; null si la sesión no vale.
-- El modelo elige el ejercicio con texto libre: se compara sin mayúsculas ni acentos, primero exacto y si no «contiene».

-- Texto comparable: minúsculas, sin acentos y sin espacios de más.
create or replace function public.texto_busqueda(p text) returns text
language sql immutable set search_path = public as $$
  select regexp_replace(lower(translate(trim(coalesce(p, '')), 'ÁÉÍÓÚÜÑáéíóúüñ', 'AEIOUUNaeiouun')), '\s+', ' ', 'g')
$$;

-- Una fila por serie hecha (solo series bien formadas: [reps, kg] con números). Interna: no se expone.
create or replace function public.alumno_series(p_dni text)
returns table (entrenamiento_id uuid, fecha timestamptz, ejercicio text, orden integer, reps numeric, kg numeric)
language sql stable security definer set search_path = public as $$
  select e.id, e.fecha, left(trim(ej ->> 'nombre'), 80), s.n::int, (s.v ->> 0)::numeric, (s.v ->> 1)::numeric
  from entrenamientos e
  cross join lateral jsonb_array_elements(case when jsonb_typeof(e.ejercicios) = 'array' then e.ejercicios else '[]' end) ej
  cross join lateral jsonb_array_elements(case when jsonb_typeof(ej -> 'series') = 'array' then ej -> 'series' else '[]' end)
    with ordinality s(v, n)
  where e.dni = p_dni
    and coalesce(trim(ej ->> 'nombre'), '') <> ''
    and jsonb_typeof(s.v) = 'array'
    and jsonb_typeof(s.v -> 0) = 'number' and jsonb_typeof(s.v -> 1) = 'number'
    and (s.v ->> 0)::numeric between 0 and 1000 and (s.v ->> 1)::numeric between 0 and 2000
$$;

-- Nombres de ejercicio del alumno que coinciden con lo pedido: exacto o, si no hay, los que contienen todas las palabras
-- (en cualquier orden: «banca press» encuentra «Press banca plano»). Máximo 5. Interna.
create or replace function public.alumno_ejercicios_que_coinciden(p_dni text, p_ejercicio text)
returns table (ejercicio text)
language sql stable security definer set search_path = public as $$
  with nombres as (
    select s.ejercicio, texto_busqueda(s.ejercicio) as clave, count(*) as n
    from alumno_series(p_dni) s group by s.ejercicio
  ), q as (select texto_busqueda(left(p_ejercicio, 80)) as q)
  select n.ejercicio from nombres n, q
  where q.q <> '' and (n.clave = q.q or (not exists (select 1 from nombres x where x.clave = q.q)
                       and not exists (select 1 from unnest(string_to_array(q.q, ' ')) w where n.clave not like '%' || w || '%')))
  order by n.n desc, n.ejercicio
  limit 5
$$;

-- Los ejercicios que hizo el alumno, con cuántas veces y la última fecha (para que el modelo use el nombre exacto).
create or replace function public.alumno_ejercicios(p_token text)
returns json
language sql stable security definer set search_path = public as $$
  select case when d.dni is null then null else coalesce((
    select json_agg(json_build_object('nombre', x.ejercicio, 'sesiones', x.sesiones, 'ultima', x.ultima) order by x.sesiones desc, x.ejercicio)
    from (
      select s.ejercicio, count(distinct s.entrenamiento_id) as sesiones,
             to_char(max(s.fecha) at time zone zona_gimnasio(), 'YYYY-MM-DD') as ultima
      from alumno_series(d.dni) s group by s.ejercicio
      order by count(distinct s.entrenamiento_id) desc, s.ejercicio limit 80
    ) x), '[]'::json) end
  from (select alumno_dni(p_token) as dni) d
$$;

-- Récords de un ejercicio: mayor peso (con sus reps), mejor 1RM estimado (Epley, series de 1 a 12 reps),
-- más repeticiones en una serie y la última vez. Uno por cada nombre que coincide.
create or replace function public.alumno_records(p_token text, p_ejercicio text)
returns json
language sql stable security definer set search_path = public as $$
  select case when d.dni is null then null else coalesce((
    select json_agg(json_build_object(
      'ejercicio', c.ejercicio,
      'sesiones', (select count(distinct s.entrenamiento_id) from alumno_series(d.dni) s where s.ejercicio = c.ejercicio),
      'ultima', (select to_char(max(s.fecha) at time zone zona_gimnasio(), 'YYYY-MM-DD') from alumno_series(d.dni) s where s.ejercicio = c.ejercicio),
      'mayor_peso', (select json_build_object('kg', s.kg, 'reps', s.reps, 'fecha', to_char(s.fecha at time zone zona_gimnasio(), 'YYYY-MM-DD'))
                     from alumno_series(d.dni) s where s.ejercicio = c.ejercicio and s.kg > 0 and s.reps > 0
                     order by s.kg desc, s.reps desc, s.fecha limit 1),
      'mejor_1rm_estimado', (select json_build_object('kg', round(s.kg * (1 + s.reps / 30.0), 1), 'con_kg', s.kg, 'con_reps', s.reps,
                                                      'fecha', to_char(s.fecha at time zone zona_gimnasio(), 'YYYY-MM-DD'))
                             from alumno_series(d.dni) s where s.ejercicio = c.ejercicio and s.kg > 0 and s.reps between 1 and 12
                             order by s.kg * (1 + s.reps / 30.0) desc, s.fecha limit 1),
      'mas_reps', (select json_build_object('reps', s.reps, 'kg', s.kg, 'fecha', to_char(s.fecha at time zone zona_gimnasio(), 'YYYY-MM-DD'))
                   from alumno_series(d.dni) s where s.ejercicio = c.ejercicio and s.reps > 0
                   order by s.reps desc, s.kg desc, s.fecha limit 1)
    ))
    from alumno_ejercicios_que_coinciden(d.dni, p_ejercicio) c), '[]'::json) end
  from (select alumno_dni(p_token) as dni) d
$$;

-- Últimas sesiones de un ejercicio (de 1 a 10), con cada serie [reps, kg].
create or replace function public.alumno_historial_ejercicio(p_token text, p_ejercicio text, p_limite integer default 5)
returns json
language sql stable security definer set search_path = public as $$
  select case when d.dni is null then null else coalesce((
    select json_agg(json_build_object('ejercicio', x.ejercicio, 'fecha', x.fecha, 'series', x.series) order by x.f desc)
    from (
      select s.ejercicio, max(s.fecha) as f, to_char(max(s.fecha) at time zone zona_gimnasio(), 'YYYY-MM-DD') as fecha,
             json_agg(json_build_array(s.reps, s.kg) order by s.orden) as series
      from alumno_series(d.dni) s
      where s.ejercicio in (select ejercicio from alumno_ejercicios_que_coinciden(d.dni, p_ejercicio))
      group by s.entrenamiento_id, s.ejercicio
      order by max(s.fecha) desc
      limit least(greatest(coalesce(p_limite, 5), 1), 10)
    ) x), '[]'::json) end
  from (select alumno_dni(p_token) as dni) d
$$;

-- Resumen de un período (fechas del gimnasio, hasta 366 días): entrenamientos, series, volumen, minutos y días entrenados.
create or replace function public.alumno_resumen_periodo(p_token text, p_desde date, p_hasta date)
returns json
language sql stable security definer set search_path = public as $$
  select case when d.dni is null then null
    when p_desde is null or p_hasta is null or p_hasta < p_desde or p_hasta - p_desde > 366 then json_build_object('error', 'Período inválido (hasta 366 días)')
    else (
      select json_build_object('desde', p_desde, 'hasta', p_hasta, 'entrenamientos', count(*), 'dias', count(distinct (e.fecha at time zone zona_gimnasio())::date),
                               'series', coalesce(sum(e.series), 0), 'volumen_kg', coalesce(round(sum(e.volumen)), 0), 'minutos', coalesce(sum(e.minutos), 0))
      from entrenamientos e
      where e.dni = d.dni and (e.fecha at time zone zona_gimnasio())::date between p_desde and p_hasta
    ) end
  from (select alumno_dni(p_token) as dni) d
$$;

-- ─── Caja y Productos (GA-14) ────────────────────────────────────────────────
-- Un COBRO es una operación en el mostrador: lo que se generó (cuota y/o productos) y cuánto se pagó en el momento.
--   · Lo que falta pagar de un cobro es DEUDA (saldo = total − pagos no anulados). Una cuota vencida NO es deuda.
--   · Los pagos de una deuda se anotan en el cobro original (pagos.cobro_id), aunque se paguen otro día.
--   · Generado = total de los cobros del período · Cobrado = pagos del período (de cobros de ese período o anteriores).
--   · Un cobro no se borra nunca: se anula con motivo (y sus pagos dejan de contar).
-- Caja del día: fondo inicial + pagos en efectivo − gastos en efectivo − retiros = efectivo esperado.
--   · Con la caja cerrada no se cargan ni anulan movimientos en efectivo de ese día: primero hay que reabrirla, con motivo.
--   · Gastos y retiros tampoco se borran: se anulan con motivo y dejan de contar.
-- Todo lo escriben funciones con controles; las tablas solo las lee el administrador.

create table if not exists public.productos (
  id           uuid primary key default gen_random_uuid(),
  nombre       text not null check (length(trim(nombre)) between 1 and 60),
  precio       integer not null check (precio > 0 and precio <= 10000000),
  stock        integer not null default 0 check (stock >= 0),
  stock_minimo integer not null default 0 check (stock_minimo between 0 and 100000),
  activo       boolean not null default true,
  creado       timestamptz not null default now()
);
create unique index if not exists productos_nombre_unico on public.productos (lower(trim(nombre)));

create table if not exists public.cobros (
  id                uuid primary key default gen_random_uuid(),
  dni               text references public.alumnos (dni) on delete cascade,   -- null = venta sin alumno
  fecha             timestamptz not null default now(),
  total             integer not null check (total > 0),
  registrado_por    uuid references auth.users (id) on delete set null,
  -- Vencimiento del alumno antes y después del cobro: para volverlo atrás si se anula.
  vence_antes       date,
  vence_despues     date,
  anulado_en        timestamptz,
  anulado_por       uuid references auth.users (id) on delete set null,
  motivo_anulacion  text check (motivo_anulacion is null or length(trim(motivo_anulacion)) between 1 and 200),
  check ((anulado_en is null) = (motivo_anulacion is null))
);
create index if not exists cobros_fecha_idx on public.cobros (fecha desc);
create index if not exists cobros_dni_idx on public.cobros (dni) where dni is not null;

create table if not exists public.cobro_items (
  id           uuid primary key default gen_random_uuid(),
  cobro_id     uuid not null references public.cobros (id) on delete cascade,
  tipo         text not null check (tipo in ('cuota', 'producto')),
  plan         text references public.planes (id),
  producto_id  uuid references public.productos (id) on delete set null,
  descripcion  text not null check (length(descripcion) between 1 and 80),
  cantidad     integer not null default 1 check (cantidad between 1 and 99),
  precio_lista integer not null check (precio_lista >= 0),
  precio       integer not null check (precio >= 0),              -- unitario cobrado
  motivo       text check (motivo is null or length(trim(motivo)) between 1 and 80),
  check ((tipo = 'cuota' and plan is not null and cantidad = 1) or (tipo = 'producto' and plan is null))
);
create index if not exists cobro_items_cobro_idx on public.cobro_items (cobro_id);

-- Los pagos quedan colgados de su cobro. Venta sin alumno: sin DNI. Productos solos: sin plan.
alter table public.pagos add column if not exists cobro_id uuid references public.cobros (id) on delete cascade;
alter table public.pagos add column if not exists anulado boolean not null default false;
alter table public.pagos alter column dni drop not null;
alter table public.pagos alter column plan drop not null;
create index if not exists pagos_cobro_idx on public.pagos (cobro_id) where cobro_id is not null;

create table if not exists public.gastos (
  id             uuid primary key default gen_random_uuid(),
  fecha          date not null default public.hoy_gimnasio(),
  descripcion    text not null check (length(trim(descripcion)) between 1 and 120),
  categoria      text not null default 'Otros' check (length(trim(categoria)) between 1 and 40),
  medio          text not null check (medio in ('transferencia', 'efectivo', 'mercadopago')),
  monto          integer not null check (monto > 0 and monto <= 100000000),
  registrado_por uuid references auth.users (id) on delete set null,
  creado         timestamptz not null default now()
);
create index if not exists gastos_fecha_idx on public.gastos (fecha desc);
create index if not exists gastos_creado_idx on public.gastos (creado);   -- para caja_inicio()

-- Retiro de efectivo: sale plata de la caja pero NO es un gasto (no cambia el resultado).
create table if not exists public.retiros (
  id             uuid primary key default gen_random_uuid(),
  fecha          timestamptz not null default now(),
  monto          integer not null check (monto > 0 and monto <= 100000000),
  motivo         text not null check (length(trim(motivo)) between 1 and 120),
  quien          text not null check (length(trim(quien)) between 1 and 80),
  registrado_por uuid references auth.users (id) on delete set null
);
create index if not exists retiros_fecha_idx on public.retiros (fecha desc);

-- Una fila por día: apertura (fondo) y cierre (contado). Si no se abrió, el fondo es $0.
create table if not exists public.cajas (
  dia          date primary key,
  fondo        integer not null default 0 check (fondo between 0 and 100000000),
  abierta_en   timestamptz,
  abierta_por  uuid references auth.users (id) on delete set null,
  cerrada_en   timestamptz,
  cerrada_por  uuid references auth.users (id) on delete set null,
  esperado     integer,                                            -- foto del esperado al cerrar
  contado      integer check (contado is null or contado between 0 and 100000000),
  observacion  text check (observacion is null or length(observacion) <= 300),
  check ((cerrada_en is null) = (contado is null))
);

-- Plan y día de ciclo del alumno antes del cobro: para volverlos atrás si se anula.
alter table public.cobros add column if not exists plan_antes text;
alter table public.cobros add column if not exists dia_ciclo_antes integer;

-- Orden real de los cobros: se asigna al insertar, con la fila del alumno bloqueada. `fecha` no sirve para esto porque es el
-- inicio de la transacción, y dos cobros solapados pueden quedar invertidos. Los cobros existentes se numeran por (fecha, id).
-- Todo junto y con la tabla bloqueada: mientras se numera no entra ningún cobro y la secuencia nunca baja.
do $$
begin
  lock table public.cobros in access exclusive mode;
  create sequence if not exists public.cobros_orden_seq;
  alter table public.cobros add column if not exists orden bigint;
  if exists (select 1 from public.cobros where orden is null) then
    alter table public.cobros disable trigger user;   -- numerar no es un cambio que deba quedar en auditoría
    update public.cobros c
       set orden = n.maximo + n.fila
      from (select x.id, row_number() over (order by x.fecha, x.id) as fila,
                   (select coalesce(max(y.orden), 0) from public.cobros y) as maximo
              from public.cobros x where x.orden is null) n
     where c.id = n.id;
    alter table public.cobros enable trigger user;
  end if;
  perform setval('public.cobros_orden_seq', greatest(s.last_value, m.maximo), s.is_called or m.maximo >= s.last_value)
    from public.cobros_orden_seq s, (select coalesce(max(orden), 0) as maximo from public.cobros) m;
  alter sequence public.cobros_orden_seq owned by public.cobros.orden;
  alter table public.cobros alter column orden set default nextval('public.cobros_orden_seq');
  alter table public.cobros alter column orden set not null;
end $$;
create unique index if not exists cobros_orden_unico on public.cobros (orden);
-- Los cobros se crean solo con funciones security definer: la API no necesita tocar la secuencia.
revoke all on sequence public.cobros_orden_seq from anon, authenticated;

-- Gastos y retiros anulados: quedan a la vista, con su motivo, pero no cuentan.
alter table public.gastos add column if not exists anulado_en timestamptz;
alter table public.gastos add column if not exists anulado_por uuid references auth.users (id) on delete set null;
alter table public.gastos add column if not exists motivo_anulacion text;
alter table public.gastos drop constraint if exists gastos_motivo_anulacion_largo;
alter table public.gastos add constraint gastos_motivo_anulacion_largo
  check (motivo_anulacion is null or length(trim(motivo_anulacion)) between 1 and 200);
alter table public.gastos drop constraint if exists gastos_anulacion_completa;
alter table public.gastos add constraint gastos_anulacion_completa check ((anulado_en is null) = (motivo_anulacion is null));

alter table public.retiros add column if not exists anulado_en timestamptz;
alter table public.retiros add column if not exists anulado_por uuid references auth.users (id) on delete set null;
alter table public.retiros add column if not exists motivo_anulacion text;
alter table public.retiros drop constraint if exists retiros_motivo_anulacion_largo;
alter table public.retiros add constraint retiros_motivo_anulacion_largo
  check (motivo_anulacion is null or length(trim(motivo_anulacion)) between 1 and 200);
alter table public.retiros drop constraint if exists retiros_anulacion_completa;
alter table public.retiros add constraint retiros_anulacion_completa check ((anulado_en is null) = (motivo_anulacion is null));

-- Cada reapertura de una caja cerrada: el motivo y la foto del cierre que se deshizo.
create table if not exists public.cajas_reaperturas (
  id                   uuid primary key default gen_random_uuid(),
  dia                  date not null references public.cajas (dia) on delete cascade,
  motivo               text not null check (length(trim(motivo)) between 1 and 200),
  reabierta_en         timestamptz not null default now(),
  reabierta_por        uuid references auth.users (id) on delete set null,
  esperado_anterior    integer,
  contado_anterior     integer,
  observacion_anterior text,
  cerrada_en_anterior  timestamptz,
  cerrada_por_anterior uuid references auth.users (id) on delete set null
);
create index if not exists cajas_reaperturas_dia_idx on public.cajas_reaperturas (dia, reabierta_en desc);

create table if not exists public.movimientos_stock (
  id             uuid primary key default gen_random_uuid(),
  producto_id    uuid not null references public.productos (id) on delete cascade,
  fecha          timestamptz not null default now(),
  tipo           text not null check (tipo in ('alta', 'venta', 'reposicion', 'ajuste', 'anulacion')),
  cantidad       integer not null check (cantidad <> 0),
  costo          integer check (costo is null or costo > 0),
  motivo         text check (motivo is null or length(motivo) <= 120),
  cobro_id       uuid references public.cobros (id) on delete set null,
  gasto_id       uuid references public.gastos (id) on delete set null,
  registrado_por uuid references auth.users (id) on delete set null
);
create index if not exists movimientos_stock_producto_idx on public.movimientos_stock (producto_id, fecha desc);

-- RLS: solo el administrador lee; nadie escribe directo (solo las funciones de abajo).
alter table public.productos         enable row level security;
alter table public.cobros            enable row level security;
alter table public.cobro_items       enable row level security;
alter table public.gastos            enable row level security;
alter table public.retiros           enable row level security;
alter table public.cajas             enable row level security;
alter table public.cajas_reaperturas enable row level security;
alter table public.movimientos_stock enable row level security;
revoke all on public.productos, public.cobros, public.cobro_items, public.gastos, public.retiros, public.cajas,
  public.cajas_reaperturas, public.movimientos_stock from anon;
revoke insert, update, delete, truncate on public.productos, public.cobros, public.cobro_items, public.gastos,
  public.retiros, public.cajas, public.cajas_reaperturas, public.movimientos_stock from authenticated;
grant select on public.productos, public.cobros, public.cobro_items, public.gastos, public.retiros, public.cajas,
  public.cajas_reaperturas, public.movimientos_stock to authenticated;
drop policy if exists productos_admin on public.productos;
create policy productos_admin on public.productos for select to authenticated using (es_admin());
drop policy if exists cobros_admin on public.cobros;
create policy cobros_admin on public.cobros for select to authenticated using (es_admin());
drop policy if exists cobro_items_admin on public.cobro_items;
create policy cobro_items_admin on public.cobro_items for select to authenticated using (es_admin());
drop policy if exists gastos_admin on public.gastos;
create policy gastos_admin on public.gastos for select to authenticated using (es_admin());
drop policy if exists retiros_admin on public.retiros;
create policy retiros_admin on public.retiros for select to authenticated using (es_admin());
drop policy if exists cajas_admin on public.cajas;
create policy cajas_admin on public.cajas for select to authenticated using (es_admin());
drop policy if exists cajas_reaperturas_admin on public.cajas_reaperturas;
create policy cajas_reaperturas_admin on public.cajas_reaperturas for select to authenticated using (es_admin());
drop policy if exists movimientos_stock_admin on public.movimientos_stock;
create policy movimientos_stock_admin on public.movimientos_stock for select to authenticated using (es_admin());

-- Día de una fecha en la zona del gimnasio.
create or replace function public.dia_gimnasio(p_fecha timestamptz) returns date
language sql stable set search_path = public as $$
  select (p_fecha at time zone zona_gimnasio())::date
$$;

-- Interna: primer día en que se usó la Caja (null si todavía no se usó). No depende de abrir o cerrar cajas nuevas, y usa
-- `creado` en gastos para que cargar hoy un gasto con fecha atrasada no corra el inicio.
create or replace function public.caja_inicio() returns date
language sql stable security definer set search_path = public as $$
  select least(
    (select min(c.dia) from cajas c),
    (select dia_gimnasio(min(c.fecha)) from cobros c),
    (select dia_gimnasio(min(g.creado)) from gastos g),
    (select dia_gimnasio(min(r.fecha)) from retiros r)
  )
$$;

-- Interna: frena un movimiento en efectivo sobre una caja cerrada. El lock compartido hace que un cierre en curso espere a
-- los movimientos ya empezados y que los nuevos esperen al cierre: así ninguno queda afuera del arqueo.
create or replace function public.exigir_caja_abierta(p_dia date) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform pg_advisory_xact_lock_shared(hashtext('caja_dia'), p_dia - date '2000-01-01');
  if exists (select 1 from cajas c where c.dia = p_dia and c.cerrada_en is not null) then
    raise exception 'La caja del % está cerrada. Un administrador tiene que reabrirla desde Cierres para cargar o anular movimientos en efectivo.',
      to_char(p_dia, 'DD/MM');
  end if;
end $$;

-- Disparadores del bloqueo: solo miran lo que cambia el arqueo. Sin usuario (seed o mantenimiento por SQL) no bloquean.
create or replace function public.pagos_exigir_caja() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_viejo date; v_nuevo date;
begin
  if auth.uid() is null then return new; end if;
  if tg_op = 'UPDATE' then
    if (new.monto, new.medio, new.fecha, new.anulado) is not distinct from (old.monto, old.medio, old.fecha, old.anulado) then
      return new;
    end if;
    if old.medio = 'efectivo' and not old.anulado then v_viejo := dia_gimnasio(old.fecha); end if;
  end if;
  if new.medio = 'efectivo' and not new.anulado then v_nuevo := dia_gimnasio(new.fecha); end if;
  if v_viejo is not null then perform exigir_caja_abierta(v_viejo); end if;
  if v_nuevo is not null and v_nuevo is distinct from v_viejo then perform exigir_caja_abierta(v_nuevo); end if;
  return new;
end $$;

create or replace function public.gastos_exigir_caja() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_viejo date; v_nuevo date;
begin
  if auth.uid() is null then return new; end if;
  if tg_op = 'UPDATE' then
    if (new.monto, new.medio, new.fecha, new.anulado_en) is not distinct from (old.monto, old.medio, old.fecha, old.anulado_en) then
      return new;
    end if;
    if old.medio = 'efectivo' and old.anulado_en is null then v_viejo := old.fecha; end if;
  end if;
  if new.medio = 'efectivo' and new.anulado_en is null then v_nuevo := new.fecha; end if;
  if v_viejo is not null then perform exigir_caja_abierta(v_viejo); end if;
  if v_nuevo is not null and v_nuevo is distinct from v_viejo then perform exigir_caja_abierta(v_nuevo); end if;
  return new;
end $$;

create or replace function public.retiros_exigir_caja() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_viejo date; v_nuevo date;
begin
  if auth.uid() is null then return new; end if;
  if tg_op = 'UPDATE' then
    if (new.monto, new.fecha, new.anulado_en) is not distinct from (old.monto, old.fecha, old.anulado_en) then
      return new;
    end if;
    if old.anulado_en is null then v_viejo := dia_gimnasio(old.fecha); end if;
  end if;
  if new.anulado_en is null then v_nuevo := dia_gimnasio(new.fecha); end if;
  if v_viejo is not null then perform exigir_caja_abierta(v_viejo); end if;
  if v_nuevo is not null and v_nuevo is distinct from v_viejo then perform exigir_caja_abierta(v_nuevo); end if;
  return new;
end $$;

drop trigger if exists pagos_caja_abierta on public.pagos;
create trigger pagos_caja_abierta before insert or update on public.pagos
  for each row execute function public.pagos_exigir_caja();
drop trigger if exists gastos_caja_abierta on public.gastos;
create trigger gastos_caja_abierta before insert or update on public.gastos
  for each row execute function public.gastos_exigir_caja();
drop trigger if exists retiros_caja_abierta on public.retiros;
create trigger retiros_caja_abierta before insert or update on public.retiros
  for each row execute function public.retiros_exigir_caja();

-- Saldo de un cobro: lo que falta pagar (0 si está anulado).
create or replace function public.saldo_cobro(p_cobro uuid) returns integer
language sql stable security definer set search_path = public as $$
  select case when c.anulado_en is not null then 0
              else c.total - coalesce((select sum(p.monto) from pagos p where p.cobro_id = c.id and not p.anulado), 0)::int end
  from cobros c where c.id = p_cobro
$$;

-- Anota los pagos de UN cobro: una fila por medio (máximo 2; si son 2, comparten `grupo` como un pago mixto).
-- Interna: la usan anotar_pagos y cobrar.
create or replace function public.pagar_cobro(p_cobro uuid, p_partes jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_dni text; v_plan text; v_grupo uuid; v_n integer := jsonb_array_length(coalesce(p_partes, '[]'::jsonb)); x jsonb;
begin
  if v_n = 0 then return; end if;
  if v_n > 2 then raise exception 'Máximo dos medios de pago'; end if;
  select c.dni, (select i.plan from cobro_items i where i.cobro_id = c.id and i.tipo = 'cuota' limit 1)
    into v_dni, v_plan from cobros c where c.id = p_cobro;
  if v_n = 2 then v_grupo := gen_random_uuid(); end if;
  for x in select * from jsonb_array_elements(p_partes) loop
    insert into pagos (dni, monto, medio, plan, registrado_por, grupo, cobro_id)
    values (v_dni, (x->>'monto')::int, x->>'medio', v_plan, auth.uid(), v_grupo, p_cobro);
  end loop;
end $$;

-- Pago de cuota de las pantallas de siempre (alta y renovación): ahora también queda como un cobro con su ítem.
-- Interna: la usan alta_alumno y registrar_cobro; nadie la llama de afuera (no tiene permisos para ejecutarla).
-- Devuelve el cobro creado, para que quien la llama guarde cómo estaba el alumno antes.
drop function if exists public.anotar_pagos(text, text, text, integer, text, integer);
create or replace function public.anotar_pagos(p_dni text, p_plan text, p_medio text, p_monto integer, p_medio2 text, p_monto2 integer)
returns uuid
language plpgsql security definer set search_path = public as $$
declare v_cobro uuid; v_total integer; v_lista integer; v_partes jsonb;
begin
  if p_medio is null or p_medio not in ('transferencia', 'efectivo', 'mercadopago') then raise exception 'Medio de pago inválido'; end if;
  if p_monto is null or p_monto <= 0 then raise exception 'Monto inválido'; end if;
  if p_medio2 is null and p_monto2 is null then
    v_partes := jsonb_build_array(jsonb_build_object('medio', p_medio, 'monto', p_monto));
  else
    if p_medio2 is null or p_monto2 is null or p_monto2 <= 0 then raise exception 'Completá el segundo medio de pago y su monto'; end if;
    if p_medio2 not in ('transferencia', 'efectivo', 'mercadopago') then raise exception 'Medio de pago inválido'; end if;
    if p_medio2 = p_medio then raise exception 'Los dos medios de pago tienen que ser distintos'; end if;
    v_partes := jsonb_build_array(jsonb_build_object('medio', p_medio, 'monto', p_monto), jsonb_build_object('medio', p_medio2, 'monto', p_monto2));
  end if;
  v_total := p_monto + coalesce(p_monto2, 0);
  select precio into v_lista from planes where id = p_plan;
  insert into cobros (dni, total, registrado_por) values (p_dni, v_total, auth.uid()) returning id into v_cobro;
  insert into cobro_items (cobro_id, tipo, plan, descripcion, precio_lista, precio, motivo)
  select v_cobro, 'cuota', p.id, p.corto, coalesce(v_lista, v_total), v_total, case when v_total <> v_lista then 'Otro' end
  from planes p where p.id = p_plan;
  perform pagar_cobro(v_cobro, v_partes);
  return v_cobro;
end $$;

-- Deudas abiertas (cobros con saldo), de la más vieja a la más nueva. Con DNI: las de ese alumno (para el modal de cobro,
-- también lo usan los entrenadores con permiso). Sin DNI: todas (solo el administrador).
drop function if exists public.deudas(text);
create or replace function public.deudas(p_dni text default null)
returns table (cobro_id uuid, dni text, fecha timestamptz, concepto text, total integer, pagado integer, saldo integer)
language plpgsql stable security definer set search_path = public as $$
begin
  if not puede_dar_altas() then raise exception 'No tenés permiso para ver deudas'; end if;
  if p_dni is null and not es_admin() then raise exception 'Solo el administrador ve todas las deudas'; end if;
  return query
  select c.id, c.dni, c.fecha,
         (select string_agg(case when i.cantidad > 1 then i.descripcion || ' ×' || i.cantidad else i.descripcion end, ' + ' order by i.tipo, i.descripcion)
            from cobro_items i where i.cobro_id = c.id),
         c.total, (c.total - s.saldo)::int, s.saldo
  from cobros c
  cross join lateral (select saldo_cobro(c.id) as saldo) s
  where c.anulado_en is null and c.dni is not null and (p_dni is null or c.dni = p_dni) and s.saldo > 0
  order by c.fecha, c.id;
end $$;

-- Productos para el modal de cobro (activos, con precio y stock): administrador y entrenadores con permiso.
create or replace function public.listar_productos()
returns table (id uuid, nombre text, precio integer, stock integer, stock_minimo integer)
language sql stable security definer set search_path = public as $$
  select p.id, p.nombre, p.precio, p.stock, p.stock_minimo from productos p
  where puede_dar_altas() and p.activo order by lower(p.nombre)
$$;

-- El cobro del mostrador. p_datos:
--   { dni?: text,                                   sin dni = venta sin alumno (solo productos, pago completo)
--     cuota?: { plan, precio, motivo? },            precio distinto al de lista → motivo obligatorio
--     productos?: [{ id, cantidad }],               al precio del producto; baja el stock
--     deudas?: [cobro_id],                          deudas anteriores del mismo alumno que se incluyen
--     pagos: [{ medio, monto }] }                   0, 1 o 2 medios. 0 = queda todo pendiente
-- Lo que se paga va primero a las deudas incluidas (la más vieja primero) y después al cobro nuevo.
-- Devuelve { cobro_id, total, pagado, debe }.
create or replace function public.cobrar(p_datos jsonb) returns json
language plpgsql security definer set search_path = public as $$
declare
  v_dni text := nullif(trim(coalesce(p_datos->>'dni', '')), '');
  v_cuota jsonb := nullif(p_datos->'cuota', 'null'::jsonb);
  v_prods jsonb := coalesce(nullif(p_datos->'productos', 'null'::jsonb), '[]'::jsonb);
  v_deudas jsonb := coalesce(nullif(p_datos->'deudas', 'null'::jsonb), '[]'::jsonb);
  v_pagos jsonb := coalesce(nullif(p_datos->'pagos', 'null'::jsonb), '[]'::jsonb);
  v_plan text; v_lista integer; v_activo boolean; v_precio integer; v_motivo text; v_corto text;
  v_total integer := 0; v_deuda_total integer := 0; v_paga integer := 0;
  v_cobro uuid; v_vence date; v_plan_antes text; v_ciclo integer; v_nuevo_vence date; v_baja timestamptz;
  v_prod record; x jsonb; v_id uuid; v_cant integer; v_saldo integer;
  v_restos integer[]; v_medios text[]; v_partes jsonb; v_toma integer; i integer;
  v_objetivos uuid[] := '{}'; v_obj uuid;
begin
  if not puede_dar_altas() then raise exception 'No tenés permiso para registrar cobros'; end if;
  if jsonb_typeof(v_prods) <> 'array' or jsonb_typeof(v_deudas) <> 'array' or jsonb_typeof(v_pagos) <> 'array' then
    raise exception 'Datos del cobro inválidos';
  end if;

  -- Alumno
  if v_dni is not null then
    select vence, plan, dia_ciclo, baja into v_vence, v_plan_antes, v_ciclo, v_baja from alumnos where dni = v_dni for update;
    if not found then raise exception 'No se encontró el alumno'; end if;
    if v_baja is not null then raise exception 'Ese alumno está dado de baja: reactivalo para cobrarle'; end if;
  elsif v_cuota is not null or jsonb_array_length(v_deudas) > 0 then
    raise exception 'Una venta sin alumno es solo de productos';
  end if;

  -- Pagos: máximo 2 medios distintos, montos enteros positivos
  if jsonb_array_length(v_pagos) > 2 then raise exception 'Máximo dos medios de pago'; end if;
  for x in select * from jsonb_array_elements(v_pagos) loop
    if coalesce(x->>'medio', '') not in ('transferencia', 'efectivo', 'mercadopago') then raise exception 'Medio de pago inválido'; end if;
    if coalesce(jsonb_typeof(x->'monto'), '') <> 'number' or (x->>'monto')::numeric <> floor((x->>'monto')::numeric) or (x->>'monto')::numeric <= 0
      then raise exception 'Monto de pago inválido'; end if;
    v_paga := v_paga + (x->>'monto')::int;
    v_medios := array_append(v_medios, x->>'medio');
    v_restos := array_append(v_restos, (x->>'monto')::int);
  end loop;
  if array_length(v_medios, 1) = 2 and v_medios[1] = v_medios[2] then raise exception 'Los dos medios de pago tienen que ser distintos'; end if;

  -- Cuota
  if v_cuota is not null then
    v_plan := v_cuota->>'plan';
    select precio, activo, corto into v_lista, v_activo, v_corto from planes where id = v_plan;
    if v_lista is null then raise exception 'Plan inválido'; end if;
    if not v_activo then raise exception 'Ese plan no está disponible'; end if;
    if coalesce(jsonb_typeof(v_cuota->'precio'), '') <> 'number' or (v_cuota->>'precio')::numeric <> floor((v_cuota->>'precio')::numeric) then
      raise exception 'Precio de la cuota inválido';
    end if;
    v_precio := (v_cuota->>'precio')::int;
    if v_precio <= 0 then raise exception 'El precio de la cuota tiene que ser mayor a cero'; end if;
    -- Mismos topes que registrar_cobro: entrenadores hasta 30 % de descuento; nadie más de 3 veces el precio.
    if v_precio::bigint > v_lista::bigint * 3 then raise exception 'El precio es mucho mayor al del plan: revisalo'; end if;
    if not es_admin() and v_precio < ceil(v_lista * 0.7) then
      raise exception 'El precio no puede ser menor al 70 %% del plan. Para un descuento mayor, pedíselo al administrador';
    end if;
    v_motivo := nullif(trim(coalesce(v_cuota->>'motivo', '')), '');
    if v_precio <> v_lista and v_motivo is null then raise exception 'Elegí el motivo del cambio de precio'; end if;
    if v_precio = v_lista then v_motivo := null; end if;
    v_total := v_total + v_precio;
  end if;

  -- Productos (se bloquean las filas para que dos cobros a la vez no vendan el mismo stock)
  for x in select * from jsonb_array_elements(v_prods) loop
    begin
      v_id := (x->>'id')::uuid;
    exception when others then raise exception 'Producto inválido';
    end;
    if coalesce(jsonb_typeof(x->'cantidad'), '') <> 'number' or (x->>'cantidad')::numeric <> floor((x->>'cantidad')::numeric) then
      raise exception 'Cantidad inválida';
    end if;
    v_cant := (x->>'cantidad')::int;
    if v_cant < 1 or v_cant > 99 then raise exception 'Cantidad inválida'; end if;
    if (select count(*) from jsonb_array_elements(v_prods) y where y->>'id' = x->>'id') > 1 then
      raise exception 'Un producto está repetido';
    end if;
    select * into v_prod from productos where id = v_id for update;
    if not found or not v_prod.activo then raise exception 'Producto no disponible'; end if;
    if v_prod.stock < v_cant then
      raise exception 'No hay stock suficiente de % (quedan %)', v_prod.nombre, v_prod.stock;
    end if;
    v_total := v_total + v_prod.precio * v_cant;
  end loop;

  -- Deudas anteriores incluidas: del mismo alumno, sin anular y con saldo
  for x in select * from jsonb_array_elements(v_deudas) loop
    begin
      v_id := (x #>> '{}')::uuid;
    exception when others then raise exception 'Deuda inválida';
    end;
    if v_id = any(v_objetivos) then raise exception 'Una deuda está repetida'; end if;
    perform 1 from cobros where id = v_id and dni = v_dni and anulado_en is null for update;
    if not found then raise exception 'La deuda no es de este alumno'; end if;
    v_saldo := saldo_cobro(v_id);
    if v_saldo <= 0 then raise exception 'Esa deuda ya está paga'; end if;
    v_deuda_total := v_deuda_total + v_saldo;
    v_objetivos := array_append(v_objetivos, v_id);
  end loop;
  -- Las deudas se pagan de la más vieja a la más nueva.
  select coalesce(array_agg(c.id order by c.fecha, c.id), '{}') into v_objetivos from cobros c where c.id = any(v_objetivos);

  if v_total = 0 and v_deuda_total = 0 then raise exception 'No hay nada para cobrar'; end if;
  if v_paga > v_total + v_deuda_total then raise exception 'El pago es mayor a lo que hay que cobrar'; end if;
  if v_dni is null and v_paga <> v_total then raise exception 'Una venta sin alumno se cobra completa'; end if;
  if v_total = 0 and v_paga = 0 then raise exception 'Para cobrar una deuda, cargá cuánto paga'; end if;

  -- Cobro nuevo (si hay cuota o productos)
  if v_total > 0 then
    insert into cobros (dni, total, registrado_por) values (v_dni, v_total, auth.uid()) returning id into v_cobro;
    if v_cuota is not null then
      insert into cobro_items (cobro_id, tipo, plan, descripcion, precio_lista, precio, motivo)
      values (v_cobro, 'cuota', v_plan, v_corto, v_lista, v_precio, v_motivo);
      v_nuevo_vence := proximo_vencimiento(v_vence, v_plan, v_ciclo);
      update alumnos
         set plan = v_plan,
             vence = v_nuevo_vence,
             dia_ciclo = case when v_plan = 'dia' then dia_ciclo else dia_de_ciclo(vence, dia_ciclo) end
       where dni = v_dni;
      update cobros set vence_antes = v_vence, vence_despues = v_nuevo_vence, plan_antes = v_plan_antes, dia_ciclo_antes = v_ciclo
       where id = v_cobro;
    end if;
    for x in select * from jsonb_array_elements(v_prods) loop
      select * into v_prod from productos where id = (x->>'id')::uuid;
      v_cant := (x->>'cantidad')::int;
      insert into cobro_items (cobro_id, tipo, producto_id, descripcion, cantidad, precio_lista, precio)
      values (v_cobro, 'producto', v_prod.id, v_prod.nombre, v_cant, v_prod.precio, v_prod.precio);
      update productos set stock = stock - v_cant where id = v_prod.id;
      insert into movimientos_stock (producto_id, tipo, cantidad, cobro_id, registrado_por)
      values (v_prod.id, 'venta', -v_cant, v_cobro, auth.uid());
    end loop;
    v_objetivos := array_append(v_objetivos, v_cobro);
  end if;

  -- Reparto del pago: a cada cobro (deudas viejas primero) se le asigna lo que falta, tomando del primer medio y después del segundo.
  foreach v_obj in array v_objetivos loop
    v_saldo := saldo_cobro(v_obj);
    v_partes := '[]'::jsonb;
    if v_medios is not null then
      for i in 1 .. array_length(v_medios, 1) loop
        exit when v_saldo = 0;
        v_toma := least(v_saldo, v_restos[i]);
        if v_toma > 0 then
          v_partes := v_partes || jsonb_build_object('medio', v_medios[i], 'monto', v_toma);
          v_restos[i] := v_restos[i] - v_toma;
          v_saldo := v_saldo - v_toma;
        end if;
      end loop;
    end if;
    perform pagar_cobro(v_obj, v_partes);
  end loop;

  return json_build_object('cobro_id', v_cobro, 'total', v_total + v_deuda_total, 'pagado', v_paga,
                           'debe', v_total + v_deuda_total - v_paga);
end $$;

-- Anular un cobro (solo el administrador, con motivo). No se borra: queda tachado. Sus pagos dejan de contar,
-- los productos vuelven al stock y, si nadie renovó después, el vencimiento, el plan y el día de ciclo vuelven a como estaban.
-- Los cobros anteriores a guardar el plan (plan_antes null) solo restauran el vencimiento.
-- Con un cobro de cuota vivo posterior no se restaura nada: cuando ese se anule, la cadena revierte también a este.
-- Al restaurar se sigue hacia atrás por los cobros ya anulados que habían quedado debajo, para que ninguno deje su extensión
-- en el vencimiento, sin importar el orden en que se anularon. El primer cobro vivo corta la cadena.
-- «Posterior» y «anterior» se miden con `orden`, que refleja el orden real en que se tomó el lock del alumno.
create or replace function public.anular_cobro(p_cobro uuid, p_motivo text) returns void
language plpgsql security definer set search_path = public as $$
declare v_c cobros; v_previo cobros; v_dni text; v_vence date; v_orden bigint; it record;
begin
  if not es_admin() then raise exception 'Solo el administrador puede anular cobros'; end if;
  if coalesce(trim(p_motivo), '') = '' then raise exception 'Escribí el motivo de la anulación'; end if;
  if length(trim(p_motivo)) > 200 then raise exception 'El motivo es muy largo'; end if;
  -- Primero el alumno (mismo orden que cobrar): dos anulaciones del mismo alumno van de a una y cada una ve la anterior.
  select dni into v_dni from cobros where id = p_cobro;
  if v_dni is not null then perform 1 from alumnos where dni = v_dni for update; end if;
  select * into v_c from cobros where id = p_cobro for update;
  if not found then raise exception 'No se encontró el cobro'; end if;
  if v_c.anulado_en is not null then raise exception 'Ese cobro ya está anulado'; end if;
  update cobros set anulado_en = now(), anulado_por = auth.uid(), motivo_anulacion = trim(p_motivo) where id = p_cobro;
  update pagos set anulado = true where cobro_id = p_cobro;
  for it in select producto_id, cantidad from cobro_items where cobro_id = p_cobro and tipo = 'producto' and producto_id is not null loop
    update productos set stock = stock + it.cantidad where id = it.producto_id;
    insert into movimientos_stock (producto_id, tipo, cantidad, cobro_id, motivo, registrado_por)
    values (it.producto_id, 'anulacion', it.cantidad, p_cobro, 'Cobro anulado', auth.uid());
  end loop;
  if v_c.dni is not null and v_c.vence_antes is not null then
    update alumnos
       set vence = v_c.vence_antes,
           plan = coalesce(v_c.plan_antes, plan),
           dia_ciclo = case when v_c.plan_antes is not null then v_c.dia_ciclo_antes else dia_ciclo end
     where dni = v_c.dni and vence = v_c.vence_despues
       and not exists (select 1 from cobros c
                        where c.dni = v_c.dni and c.anulado_en is null and c.vence_despues is not null
                          and c.orden > v_c.orden);
    if found then
      v_vence := v_c.vence_antes;
      v_orden := v_c.orden;
      loop
        -- El más reciente que dejó este vencimiento, vivo o anulado. `orden` baja en cada paso: el bucle siempre termina.
        select * into v_previo from cobros c
         where c.dni = v_c.dni and c.vence_antes is not null and c.vence_despues = v_vence
           and c.orden < v_orden
         order by c.orden desc
         limit 1;
        exit when not found or v_previo.anulado_en is null;
        update alumnos
           set vence = v_previo.vence_antes,
               plan = coalesce(v_previo.plan_antes, plan),
               dia_ciclo = case when v_previo.plan_antes is not null then v_previo.dia_ciclo_antes else dia_ciclo end
         where dni = v_c.dni;
        v_vence := v_previo.vence_antes;
        v_orden := v_previo.orden;
      end loop;
    end if;
  end if;
end $$;

-- Gasto: sale plata y cuenta como gasto del período. Categoría opcional (si no se elige, «Otros»).
create or replace function public.registrar_gasto(p_monto integer, p_descripcion text, p_categoria text, p_medio text, p_fecha date default null)
returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_fecha date := coalesce(p_fecha, hoy_gimnasio());
begin
  if not es_admin() then raise exception 'Solo el administrador puede registrar gastos'; end if;
  if p_monto is null or p_monto <= 0 then raise exception 'Monto inválido'; end if;
  if coalesce(trim(p_descripcion), '') = '' then raise exception 'Escribí qué fue el gasto'; end if;
  if p_medio is null or p_medio not in ('transferencia', 'efectivo', 'mercadopago') then raise exception 'Medio de pago inválido'; end if;
  if v_fecha > hoy_gimnasio() then raise exception 'La fecha no puede ser futura'; end if;
  if v_fecha < hoy_gimnasio() - 366 then raise exception 'La fecha es de hace más de un año'; end if;
  -- Antes del inicio no hay arqueo donde pueda entrar ese efectivo. `least` ignora el null de una Caja sin usar.
  if p_medio = 'efectivo' and v_fecha < least(caja_inicio(), hoy_gimnasio()) then
    raise exception 'No se puede cargar un gasto en efectivo de antes de empezar a usar la Caja. Cargalo con otro medio.';
  end if;
  insert into gastos (fecha, descripcion, categoria, medio, monto, registrado_por)
  values (v_fecha, trim(p_descripcion), coalesce(nullif(trim(coalesce(p_categoria, '')), ''), 'Otros'), p_medio, p_monto, auth.uid())
  returning id into v_id;
  return v_id;
end $$;

-- Retiro de efectivo: no es gasto, solo baja el efectivo de la caja.
create or replace function public.registrar_retiro(p_monto integer, p_motivo text, p_quien text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if not es_admin() then raise exception 'Solo el administrador puede registrar retiros'; end if;
  if p_monto is null or p_monto <= 0 then raise exception 'Monto inválido'; end if;
  if coalesce(trim(p_motivo), '') = '' then raise exception 'Escribí el motivo del retiro'; end if;
  if coalesce(trim(p_quien), '') = '' then raise exception 'Falta quién retira'; end if;
  insert into retiros (monto, motivo, quien, registrado_por) values (p_monto, trim(p_motivo), trim(p_quien), auth.uid())
  returning id into v_id;
  return v_id;
end $$;

-- Anular un gasto o un retiro (solo el administrador, con motivo). No se borran: quedan tachados y dejan de contar.
-- Anular un gasto de reposición no toca el stock: la mercadería entró igual.
create or replace function public.anular_gasto(p_id uuid, p_motivo text) returns void
language plpgsql security definer set search_path = public as $$
declare v_anulado timestamptz;
begin
  if not es_admin() then raise exception 'Solo el administrador puede anular gastos'; end if;
  if coalesce(trim(p_motivo), '') = '' then raise exception 'Escribí el motivo de la anulación'; end if;
  if length(trim(p_motivo)) > 200 then raise exception 'El motivo es muy largo'; end if;
  select anulado_en into v_anulado from gastos where id = p_id for update;
  if not found then raise exception 'No se encontró el gasto'; end if;
  if v_anulado is not null then raise exception 'Ese gasto ya está anulado'; end if;
  update gastos set anulado_en = now(), anulado_por = auth.uid(), motivo_anulacion = trim(p_motivo) where id = p_id;
end $$;

create or replace function public.anular_retiro(p_id uuid, p_motivo text) returns void
language plpgsql security definer set search_path = public as $$
declare v_anulado timestamptz;
begin
  if not es_admin() then raise exception 'Solo el administrador puede anular retiros'; end if;
  if coalesce(trim(p_motivo), '') = '' then raise exception 'Escribí el motivo de la anulación'; end if;
  if length(trim(p_motivo)) > 200 then raise exception 'El motivo es muy largo'; end if;
  select anulado_en into v_anulado from retiros where id = p_id for update;
  if not found then raise exception 'No se encontró el retiro'; end if;
  if v_anulado is not null then raise exception 'Ese retiro ya está anulado'; end if;
  update retiros set anulado_en = now(), anulado_por = auth.uid(), motivo_anulacion = trim(p_motivo) where id = p_id;
end $$;

-- Estado de la caja de un día: desglose del efectivo y lo informativo de los otros medios.
create or replace function public.caja_resumen(p_dia date default null) returns json
language plpgsql stable security definer set search_path = public as $$
declare
  v_dia date := coalesce(p_dia, hoy_gimnasio()); v_c cajas; r json;
  v_zona text := zona_gimnasio();
  -- El día como rango de instantes, para usar los índices por fecha. También vale en los días con cambio de horario.
  v_desde timestamptz := v_dia::timestamp at time zone v_zona;
  v_hasta timestamptz := (v_dia + 1)::timestamp at time zone v_zona;
begin
  if not es_admin() then raise exception 'Solo el administrador ve la caja'; end if;
  select * into v_c from cajas where dia = v_dia;
  with p as (select medio, monto from pagos where not anulado and fecha >= v_desde and fecha < v_hasta),
       g as (select monto from gastos where fecha = v_dia and medio = 'efectivo' and anulado_en is null),
       t as (select monto from retiros where fecha >= v_desde and fecha < v_hasta and anulado_en is null)
  select json_build_object(
    'dia', v_dia,
    'fondo', coalesce(v_c.fondo, 0),
    'abierta_en', v_c.abierta_en,
    'abierta_por', (select nombre from personal where usuario_id = v_c.abierta_por),
    'cerrada_en', v_c.cerrada_en,
    'cerrada_por', (select nombre from personal where usuario_id = v_c.cerrada_por),
    'contado', v_c.contado,
    'observacion', v_c.observacion,
    'esperado_al_cerrar', v_c.esperado,
    'ef_cobros', (select coalesce(sum(monto), 0) from p where medio = 'efectivo'),
    'n_ef_cobros', (select count(*) from p where medio = 'efectivo'),
    'ef_gastos', (select coalesce(sum(monto), 0) from g),
    'n_ef_gastos', (select count(*) from g),
    'retiros', (select coalesce(sum(monto), 0) from t),
    'n_retiros', (select count(*) from t),
    'transferencias', (select coalesce(sum(monto), 0) from p where medio = 'transferencia'),
    'n_transferencias', (select count(*) from p where medio = 'transferencia'),
    'mercadopago', (select coalesce(sum(monto), 0) from p where medio = 'mercadopago'),
    'n_mercadopago', (select count(*) from p where medio = 'mercadopago')
  ) into r;
  return (r::jsonb || jsonb_build_object('esperado',
    (r->>'fondo')::int + (r->>'ef_cobros')::int - (r->>'ef_gastos')::int - (r->>'retiros')::int))::json;
end $$;

create or replace function public.abrir_caja(p_fondo integer default 0) returns void
language plpgsql security definer set search_path = public as $$
declare v_c cajas; v_dia date := hoy_gimnasio();
begin
  if not es_admin() then raise exception 'Solo el administrador puede abrir la caja'; end if;
  if coalesce(p_fondo, 0) < 0 then raise exception 'El fondo no puede ser negativo'; end if;
  -- Antes de leer: así no pisa el fondo de una caja que se está cerrando en paralelo.
  perform pg_advisory_xact_lock(hashtext('caja_dia'), v_dia - date '2000-01-01');
  select * into v_c from cajas where dia = v_dia for update;
  if found and v_c.cerrada_en is not null then raise exception 'La caja de hoy ya se cerró'; end if;
  if found and v_c.abierta_en is not null then raise exception 'La caja de hoy ya está abierta'; end if;
  insert into cajas (dia, fondo, abierta_en, abierta_por) values (v_dia, coalesce(p_fondo, 0), now(), auth.uid())
  on conflict (dia) do update set fondo = excluded.fondo, abierta_en = excluded.abierta_en, abierta_por = excluded.abierta_por;
end $$;

-- Cerrar la caja de un día (hoy o uno anterior que quedó sin cerrar): se guarda la foto del esperado y lo contado.
create or replace function public.cerrar_caja(p_dia date, p_contado integer, p_observacion text default null) returns json
language plpgsql security definer set search_path = public as $$
declare v_c cajas; v_res json; v_esp integer;
begin
  if not es_admin() then raise exception 'Solo el administrador puede cerrar la caja'; end if;
  if p_dia is null or p_dia > hoy_gimnasio() then raise exception 'Día inválido'; end if;
  if p_contado is null or p_contado < 0 then raise exception 'Cargá cuánto efectivo contaste'; end if;
  if length(coalesce(p_observacion, '')) > 300 then raise exception 'La observación es muy larga'; end if;
  -- Antes de leer: espera a los movimientos en curso de ese día y frena los nuevos hasta terminar.
  perform pg_advisory_xact_lock(hashtext('caja_dia'), p_dia - date '2000-01-01');
  -- Una fila anterior al inicio lo correría hacia atrás y traería historial viejo como pendiente. `least` ignora el null.
  if p_dia < least(caja_inicio(), hoy_gimnasio()) then
    raise exception 'No se puede cerrar una caja de antes de empezar a usar la Caja.';
  end if;
  select * into v_c from cajas where dia = p_dia for update;
  if found and v_c.cerrada_en is not null then raise exception 'Esa caja ya está cerrada'; end if;
  v_res := caja_resumen(p_dia);
  v_esp := (v_res->>'esperado')::int;
  insert into cajas (dia, esperado, contado, observacion, cerrada_en, cerrada_por)
  values (p_dia, v_esp, p_contado, nullif(trim(coalesce(p_observacion, '')), ''), now(), auth.uid())
  on conflict (dia) do update set esperado = excluded.esperado, contado = excluded.contado, observacion = excluded.observacion,
    cerrada_en = excluded.cerrada_en, cerrada_por = excluded.cerrada_por;
  return json_build_object('esperado', v_esp, 'contado', p_contado, 'diferencia', p_contado - v_esp);
end $$;

-- Reabrir una caja cerrada (solo el administrador, con motivo): guarda la foto del cierre y la deja lista para operar y
-- volver a cerrar. El fondo no cambia y la apertura tampoco: una caja que se cerró sin abrir sigue sin apertura y, si es la
-- de hoy, se le puede cargar el fondo con abrir_caja.
create or replace function public.reabrir_caja(p_dia date, p_motivo text) returns void
language plpgsql security definer set search_path = public as $$
declare v_c cajas;
begin
  if not es_admin() then raise exception 'Solo el administrador puede reabrir la caja'; end if;
  if coalesce(trim(p_motivo), '') = '' then raise exception 'Escribí el motivo de la reapertura'; end if;
  if length(trim(p_motivo)) > 200 then raise exception 'El motivo es muy largo'; end if;
  perform pg_advisory_xact_lock(hashtext('caja_dia'), p_dia - date '2000-01-01');
  select * into v_c from cajas where dia = p_dia for update;
  if not found or v_c.cerrada_en is null then raise exception 'Esa caja no está cerrada'; end if;
  insert into cajas_reaperturas (dia, motivo, reabierta_por, esperado_anterior, contado_anterior, observacion_anterior,
                                 cerrada_en_anterior, cerrada_por_anterior)
  values (p_dia, trim(p_motivo), auth.uid(), v_c.esperado, v_c.contado, v_c.observacion, v_c.cerrada_en, v_c.cerrada_por);
  update cajas
     set cerrada_en = null, cerrada_por = null, esperado = null, contado = null, observacion = null
   where dia = p_dia;
end $$;

-- Días anteriores a hoy que falta cerrar, del más reciente al más viejo, con su efectivo esperado: caja abierta o reabierta
-- sin cerrar, o movimientos de efectivo sin cierre. Arranca en caja_inicio() (lo anterior es historial previo a la Caja).
drop function if exists public.dias_sin_cerrar();
create or replace function public.dias_sin_cerrar()
returns table (dia date, abierta boolean, esperado integer)
language plpgsql stable security definer set search_path = public as $$
declare
  v_hoy date := hoy_gimnasio();
  v_desde date;
  v_zona text := zona_gimnasio();
  v_ini timestamptz;
  v_fin timestamptz;
begin
  if not es_admin() then raise exception 'Solo el administrador ve las cajas sin cerrar'; end if;
  v_desde := caja_inicio();
  if v_desde is null then return; end if;
  v_ini := v_desde::timestamp at time zone v_zona;
  v_fin := v_hoy::timestamp at time zone v_zona;
  -- Una sola agregación por día: esperado = fondo + pagos en efectivo − gastos en efectivo − retiros (solo los vivos).
  return query
  with movimientos as (
    select (p.fecha at time zone v_zona)::date as d, p.monto::bigint as neto from pagos p
     where p.medio = 'efectivo' and not p.anulado and p.fecha >= v_ini and p.fecha < v_fin
    union all
    select g.fecha, -g.monto::bigint from gastos g
     where g.medio = 'efectivo' and g.anulado_en is null and g.fecha >= v_desde and g.fecha < v_hoy
    union all
    select (r.fecha at time zone v_zona)::date, -r.monto::bigint from retiros r
     where r.anulado_en is null and r.fecha >= v_ini and r.fecha < v_fin
  ), por_dia as (
    select m.d, sum(m.neto) as neto from movimientos m group by m.d
  )
  select coalesce(x.d, c.dia), c.abierta_en is not null, (coalesce(c.fondo, 0) + coalesce(x.neto, 0))::int
    from por_dia x
    full join (select k.* from cajas k where k.dia >= v_desde and k.dia < v_hoy) c on c.dia = x.d
   where c.cerrada_en is null
     and (x.d is not null or c.abierta_en is not null
          or exists (select 1 from cajas_reaperturas ra where ra.dia = c.dia))
   order by 1 desc;
end $$;

-- Productos: alta y edición (el stock no se edita acá: se repone o se ajusta).
create or replace function public.producto_guardar(p_id uuid, p_nombre text, p_precio integer, p_stock_minimo integer,
  p_activo boolean default true, p_stock_inicial integer default 0) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid := p_id;
begin
  if not es_admin() then raise exception 'Solo el administrador puede editar productos'; end if;
  if coalesce(trim(p_nombre), '') = '' then raise exception 'Falta el nombre'; end if;
  if p_precio is null or p_precio <= 0 then raise exception 'El precio tiene que ser mayor a cero'; end if;
  if coalesce(p_stock_minimo, 0) < 0 then raise exception 'El stock mínimo no puede ser negativo'; end if;
  if exists (select 1 from productos where lower(trim(nombre)) = lower(trim(p_nombre)) and id is distinct from p_id) then
    raise exception 'Ya hay un producto con ese nombre';
  end if;
  if v_id is null then
    if coalesce(p_stock_inicial, 0) < 0 then raise exception 'El stock inicial no puede ser negativo'; end if;
    insert into productos (nombre, precio, stock, stock_minimo, activo)
    values (trim(p_nombre), p_precio, coalesce(p_stock_inicial, 0), coalesce(p_stock_minimo, 0), coalesce(p_activo, true))
    returning id into v_id;
    if coalesce(p_stock_inicial, 0) > 0 then
      insert into movimientos_stock (producto_id, tipo, cantidad, motivo, registrado_por)
      values (v_id, 'alta', p_stock_inicial, 'Stock inicial', auth.uid());
    end if;
  else
    update productos set nombre = trim(p_nombre), precio = p_precio, stock_minimo = coalesce(p_stock_minimo, 0),
      activo = coalesce(p_activo, activo) where id = v_id;
    if not found then raise exception 'No se encontró el producto'; end if;
  end if;
  return v_id;
end $$;

-- Reponer stock. Con p_como_gasto, el costo queda también como gasto «Compra de productos».
create or replace function public.producto_reponer(p_id uuid, p_cantidad integer, p_costo integer default null,
  p_como_gasto boolean default false, p_medio text default 'efectivo') returns void
language plpgsql security definer set search_path = public as $$
declare v_p productos; v_gasto uuid;
begin
  if not es_admin() then raise exception 'Solo el administrador puede reponer stock'; end if;
  if p_cantidad is null or p_cantidad < 1 or p_cantidad > 100000 then raise exception 'Cantidad inválida'; end if;
  if p_costo is not null and p_costo <= 0 then raise exception 'El costo tiene que ser mayor a cero'; end if;
  select * into v_p from productos where id = p_id for update;
  if not found then raise exception 'No se encontró el producto'; end if;
  if p_como_gasto then
    if p_costo is null then raise exception 'Para registrarlo como gasto, cargá el costo'; end if;
    v_gasto := registrar_gasto(p_costo, 'Reposición: ' || v_p.nombre || ' ×' || p_cantidad, 'Compra de productos', p_medio, null);
  end if;
  update productos set stock = stock + p_cantidad where id = p_id;
  insert into movimientos_stock (producto_id, tipo, cantidad, costo, gasto_id, registrado_por)
  values (p_id, 'reposicion', p_cantidad, p_costo, v_gasto, auth.uid());
end $$;

-- Ajuste de stock (rotura, vencimiento o conteo). p_cantidad con signo: −1 resta una unidad.
create or replace function public.producto_ajustar(p_id uuid, p_cantidad integer, p_motivo text, p_nota text default null) returns void
language plpgsql security definer set search_path = public as $$
declare v_p productos;
begin
  if not es_admin() then raise exception 'Solo el administrador puede ajustar stock'; end if;
  if p_cantidad is null or p_cantidad = 0 or abs(p_cantidad) > 100000 then raise exception 'Cantidad inválida'; end if;
  if p_motivo is null or p_motivo not in ('rotura', 'vencimiento', 'conteo') then raise exception 'Elegí el motivo del ajuste'; end if;
  if length(coalesce(p_nota, '')) > 100 then raise exception 'La nota es muy larga'; end if;
  select * into v_p from productos where id = p_id for update;
  if not found then raise exception 'No se encontró el producto'; end if;
  if v_p.stock + p_cantidad < 0 then raise exception 'No podés restar más de lo que hay (quedan %)', v_p.stock; end if;
  update productos set stock = stock + p_cantidad where id = p_id;
  insert into movimientos_stock (producto_id, tipo, cantidad, motivo, registrado_por)
  values (p_id, 'ajuste', p_cantidad,
          initcap(p_motivo) || coalesce(' · ' || nullif(trim(coalesce(p_nota, '')), ''), ''), auth.uid());
end $$;

-- ─── Quién puede ejecutar cada función ──────────────────────────────────────
-- (Por defecto PostgreSQL deja ejecutar todo a cualquiera: se cierra y se abre lo justo.)
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.puerta_ingreso(text)                            to authenticated;   -- cuenta de puerta o personal
grant execute on function public.alumno_ingresar(text, text)                     to anon, authenticated;
grant execute on function public.alumno_salir(text)                              to anon, authenticated;
grant execute on function public.alumno_activar(text, text, text)               to anon, authenticated;
grant execute on function public.alumno_generar_codigo(text)                      to authenticated;
grant execute on function public.alumno_generar_codigos(text[], text)             to authenticated;
grant execute on function public.alumnos_acceso()                                  to authenticated;
grant execute on function public.alumno_desbloquear(text)                          to authenticated;
grant execute on function public.alumno_reiniciar_acceso(text)                     to authenticated;
grant execute on function public.alumno_dar_de_baja(text)                        to authenticated;
grant execute on function public.alumno_reactivar(text)                          to authenticated;
grant execute on function public.alumno_borrar(text)                             to authenticated;
revoke execute on function public.codigo_al_azar() from public, anon, authenticated;   -- internas: solo las usan las de arriba
revoke execute on function public.pin_debil(text, text) from public, anon, authenticated;
grant execute on function public.puerta_quitar(uuid)                             to authenticated;
grant execute on function public.es_puerta()                                     to authenticated;
-- Las del alumno reciben el token de sesión (sin token válido no leen ni escriben nada).
grant execute on function public.alumno_datos(text)                              to anon, authenticated;
grant execute on function public.alumno_plan_hoy(text)                           to anon, authenticated;
grant execute on function public.alumno_guardar_entrenamiento(text, jsonb)       to anon, authenticated;
grant execute on function public.alumno_ejercicios(text)                         to anon, authenticated;   -- herramientas del asistente
grant execute on function public.alumno_records(text, text)                      to anon, authenticated;
grant execute on function public.alumno_historial_ejercicio(text, text, integer) to anon, authenticated;
grant execute on function public.alumno_resumen_periodo(text, date, date)        to anon, authenticated;
grant execute on function public.alumno_guardar_rutina(text, jsonb)              to anon, authenticated;
grant execute on function public.alumno_borrar_rutina(text, uuid)                to anon, authenticated;
grant execute on function public.alumno_guardar_ajustes(text, jsonb)             to anon, authenticated;
grant execute on function public.alumno_perfil(text)                             to authenticated;
grant execute on function public.gimnasio_actividad()                              to anon, authenticated;
grant execute on function public.gimnasio_quienes()                                to authenticated;
grant execute on function public.asistente_consumir(text)                        to anon, authenticated;
grant execute on function public.hoy_gimnasio()                                  to anon, authenticated;
grant execute on function public.zona_gimnasio()                                 to anon, authenticated;
grant execute on function public.fijar_zona_gimnasio(text)                       to authenticated;
grant execute on function public.sonidos_puerta()                                to authenticated;   -- cuenta de puerta o personal
grant execute on function public.fijar_sonidos_puerta(text, text)                to authenticated;
grant execute on function public.listar_planes()                                 to authenticated;
grant execute on function public.alta_alumno(text, text, text, text, text, text, integer, integer, text) to authenticated;
-- La usa el disparador alumnos_normalizar al guardar un alumno: corre con los permisos de quien edita, así que tiene que poder ejecutarla.
grant execute on function public.capitalizar_nombre(text) to authenticated;
grant execute on function public.registrar_cobro(text, text, text, integer, text, integer) to authenticated;
grant execute on function public.personal_actualizar(uuid, boolean)              to authenticated;
grant execute on function public.personal_quitar(uuid)                           to authenticated;
grant execute on function public.personal_cambiar_rol(uuid, text)               to authenticated;
grant execute on function public.puede_dar_altas()                               to authenticated;
grant execute on function public.es_personal()                                   to authenticated;
grant execute on function public.es_admin()                                      to authenticated;
grant execute on function public.proximo_vencimiento(date, text, integer)        to authenticated;
grant execute on function public.dia_de_ciclo(date, integer)                     to authenticated;

-- ─── Auditoría: quién cambió qué ────────────────────────────────────────────
-- Se anota cada alta, cambio y baja en las tablas administrativas, con el usuario que lo hizo.
create or replace function public.auditar() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into auditoria (usuario, tabla, operacion, clave, antes, despues)
  values (auth.uid(), tg_table_name, tg_op,
          coalesce(to_jsonb(new), to_jsonb(old)) ->> tg_argv[0],
          case when tg_op <> 'INSERT' then to_jsonb(old) end,
          case when tg_op <> 'DELETE' then to_jsonb(new) end);
  return null;
end $$;
revoke execute on function public.auditar() from public, anon, authenticated;

drop trigger if exists auditar_alumnos on public.alumnos;
create trigger auditar_alumnos after insert or update or delete on public.alumnos for each row execute function public.auditar('dni');
drop trigger if exists auditar_rutinas on public.rutinas;
create trigger auditar_rutinas after insert or update or delete on public.rutinas for each row execute function public.auditar('id');
drop trigger if exists auditar_carpetas_rutinas on public.carpetas_rutinas;
create trigger auditar_carpetas_rutinas after insert or update or delete on public.carpetas_rutinas for each row execute function public.auditar('id');
drop trigger if exists auditar_pagos on public.pagos;
create trigger auditar_pagos after insert or update or delete on public.pagos for each row execute function public.auditar('id');
drop trigger if exists auditar_planes on public.planes;
create trigger auditar_planes after insert or update or delete on public.planes for each row execute function public.auditar('id');
drop trigger if exists auditar_personal on public.personal;
create trigger auditar_personal after insert or update or delete on public.personal for each row execute function public.auditar('usuario_id');
drop trigger if exists auditar_puertas on public.puertas;
create trigger auditar_puertas after insert or update or delete on public.puertas for each row execute function public.auditar('usuario_id');

-- ─── Fotos de las máquinas (Storage) ────────────────────────────────────────
-- Bucket público: las fotos de máquinas no son datos sensibles, y así la app del alumno las muestra con
-- una dirección común (sin pedir permisos). Solo el personal puede subir, cambiar y borrar.
-- Máximo 1 MB por foto (la app las achica a ~100 KB antes de subir) y solo imágenes.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('ejercicios', 'ejercicios', true, 1048576, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists fotos_ejercicios_ver on storage.objects;
create policy fotos_ejercicios_ver on storage.objects for select to authenticated
  using (bucket_id = 'ejercicios' and public.es_personal());

drop policy if exists fotos_ejercicios_subir on storage.objects;
create policy fotos_ejercicios_subir on storage.objects for insert to authenticated
  with check (bucket_id = 'ejercicios' and public.es_personal());

drop policy if exists fotos_ejercicios_cambiar on storage.objects;
create policy fotos_ejercicios_cambiar on storage.objects for update to authenticated
  using (bucket_id = 'ejercicios' and public.es_personal())
  with check (bucket_id = 'ejercicios' and public.es_personal());

drop policy if exists fotos_ejercicios_borrar on storage.objects;
create policy fotos_ejercicios_borrar on storage.objects for delete to authenticated
  using (bucket_id = 'ejercicios' and public.es_personal());

-- ─── Marca del gimnasio ─────────────────────────────────────────────────────
-- Nombre, logos, color, WhatsApp, dirección y mensajes de vencimiento. Una sola fila (la de `gimnasio`).
alter table public.gimnasio add column if not exists nombre            text not null default 'GymAccess';
alter table public.gimnasio add column if not exists nombre_corto      text;          -- etiqueta del ícono (PWA), hasta 12
alter table public.gimnasio add column if not exists acento            text;          -- null = amarillo de siempre
alter table public.gimnasio add column if not exists logo_claro        text;          -- nombre del objeto en el bucket «marca»
alter table public.gimnasio add column if not exists logo_oscuro       text;
alter table public.gimnasio add column if not exists whatsapp          text;          -- código de país + número, sin «+»
alter table public.gimnasio add column if not exists direccion         text;
alter table public.gimnasio add column if not exists msg_vencida       text;          -- null = texto por defecto
alter table public.gimnasio add column if not exists msg_por_vencer    text;
alter table public.gimnasio add column if not exists marca_actualizada timestamptz not null default now();

alter table public.gimnasio drop constraint if exists gimnasio_marca_valida;
alter table public.gimnasio add constraint gimnasio_marca_valida check (
  length(btrim(nombre)) between 1 and 40
  and (nombre_corto is null or length(btrim(nombre_corto)) between 1 and 12)
  and (acento is null or acento ~ '^#[0-9a-f]{6}$')
  and (logo_claro  is null or logo_claro  ~ '^[a-z0-9-]{1,60}\.(png|webp)$')   -- sin SVG
  and (logo_oscuro is null or logo_oscuro ~ '^[a-z0-9-]{1,60}\.(png|webp)$')
  and (whatsapp  is null or whatsapp ~ '^[1-9]\d{7,14}$')                      -- con código de país
  and (direccion is null or length(direccion) <= 120)
  and (msg_vencida    is null or (length(msg_vencida)    between 1 and 400
       and regexp_replace(msg_vencida,    '\{(nombre|plan|vence|gimnasio)\}', '', 'g') !~ '[{}]'))
  and (msg_por_vencer is null or (length(msg_por_vencer) between 1 and 400
       and regexp_replace(msg_por_vencer, '\{(nombre|plan|vence|gimnasio)\}', '', 'g') !~ '[{}]'))
);

-- Lo puede leer cualquiera (login, puerta, asistente). Los textos de WhatsApp solo los recibe el personal.
-- `version` es la marca de tiempo exacta (con microsegundos): la usa fijar_marca para el control optimista.
create or replace function public.marca_publica() returns json
language sql stable security definer set search_path = public as $$
  select json_build_object(
    'nombre', g.nombre, 'nombre_corto', coalesce(g.nombre_corto, left(g.nombre, 12)),
    'acento', g.acento, 'logo_claro', g.logo_claro, 'logo_oscuro', g.logo_oscuro,
    'whatsapp', g.whatsapp, 'direccion', g.direccion,
    'version', g.marca_actualizada::text,
    'mensajes', case when es_personal() then json_build_object('vencida', g.msg_vencida, 'por_vencer', g.msg_por_vencer) end)
  from public.gimnasio g where g.id = true
$$;

-- Reemplaza la marca entera. La app manda siempre todos los campos; «Restaurar» manda los valores de GymAccess
-- explícitos (nombre 'GymAccess', el resto vacío). Un nombre vacío o ausente se rechaza.
-- p_version: la `version` que leyó la pantalla. Si otra pantalla guardó antes, se rechaza.
create or replace function public.fijar_marca(p jsonb, p_version timestamptz) returns json
language plpgsql security definer set search_path = public as $$
declare v_txt text; v_actual timestamptz;
begin
  if not es_admin() then raise exception 'Solo el administrador puede cambiar la marca'; end if;
  if p is null or jsonb_typeof(p) <> 'object' then raise exception 'Datos de marca inválidos'; end if;
  if exists (select 1 from jsonb_object_keys(p) k where k not in
     ('nombre','nombre_corto','acento','logo_claro','logo_oscuro','whatsapp','direccion','msg_vencida','msg_por_vencer'))
  then raise exception 'Campo de marca desconocido'; end if;
  select marca_actualizada into v_actual from gimnasio where id = true for update;
  if p_version is null or v_actual is distinct from p_version then
    raise exception 'La marca cambió en otra pantalla: recargá para ver los cambios antes de guardar';
  end if;
  v_txt := btrim(coalesce(p->>'nombre', ''));
  if v_txt = '' then raise exception 'Poné el nombre del gimnasio'; end if;
  if length(v_txt) > 40 then raise exception 'El nombre tiene como máximo 40 caracteres'; end if;
  if length(btrim(coalesce(p->>'nombre_corto', ''))) > 12 then raise exception 'El nombre corto tiene como máximo 12 caracteres'; end if;
  if coalesce(p->>'acento', '') !~ '^(#[0-9a-fA-F]{6})?$' then raise exception 'El color tiene que ser #RRGGBB'; end if;
  update gimnasio set
    nombre         = v_txt,
    nombre_corto   = nullif(btrim(p->>'nombre_corto'), ''),
    acento         = lower(nullif(p->>'acento', '')),
    logo_claro     = nullif(p->>'logo_claro', ''),
    logo_oscuro    = nullif(p->>'logo_oscuro', ''),
    whatsapp       = nullif(regexp_replace(coalesce(p->>'whatsapp', ''), '\D', '', 'g'), ''),
    direccion      = nullif(btrim(p->>'direccion'), ''),
    msg_vencida    = nullif(btrim(p->>'msg_vencida'), ''),
    msg_por_vencer = nullif(btrim(p->>'msg_por_vencer'), ''),
    marca_actualizada = clock_timestamp()
  where id = true;
  return marca_publica();
exception when check_violation then
  raise exception 'Revisá los datos: logo (PNG o WebP), WhatsApp (con código de país, 8 a 15 números), dirección (hasta 120) o mensajes (hasta 400, solo {nombre} {plan} {vence} {gimnasio})';
end $$;

drop trigger if exists auditar_gimnasio on public.gimnasio;
create trigger auditar_gimnasio after insert or update or delete on public.gimnasio
  for each row execute function public.auditar('id');

-- Logos: bucket público (es la marca, no hay datos de nadie). Solo PNG o WebP de hasta 512 KB. Solo el administrador
-- sube, lista y borra. Sin política de update: cada logo tiene nombre único (logo-claro-<epoch>.png) y nunca se pisa.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('marca', 'marca', true, 524288, array['image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists marca_ver on storage.objects;
create policy marca_ver on storage.objects for select to authenticated
  using (bucket_id = 'marca' and public.es_admin());

drop policy if exists marca_subir on storage.objects;
create policy marca_subir on storage.objects for insert to authenticated
  with check (bucket_id = 'marca' and public.es_admin());

drop policy if exists marca_borrar on storage.objects;
create policy marca_borrar on storage.objects for delete to authenticated
  using (bucket_id = 'marca' and public.es_admin());

-- ─── Caja y Productos: permisos y auditoría (van al final: auditar() y el cierre de permisos están más arriba) ───
grant execute on function public.cobrar(jsonb)                                            to authenticated;
grant execute on function public.deudas(text)                                             to authenticated;
grant execute on function public.listar_productos()                                       to authenticated;
grant execute on function public.anular_cobro(uuid, text)                                 to authenticated;
grant execute on function public.registrar_gasto(integer, text, text, text, date)         to authenticated;
grant execute on function public.registrar_retiro(integer, text, text)                    to authenticated;
grant execute on function public.caja_resumen(date)                                       to authenticated;
grant execute on function public.abrir_caja(integer)                                      to authenticated;
grant execute on function public.cerrar_caja(date, integer, text)                         to authenticated;
grant execute on function public.reabrir_caja(date, text)                                 to authenticated;
grant execute on function public.anular_gasto(uuid, text)                                 to authenticated;
grant execute on function public.anular_retiro(uuid, text)                                to authenticated;
grant execute on function public.dias_sin_cerrar()                                        to authenticated;
grant execute on function public.producto_guardar(uuid, text, integer, integer, boolean, integer) to authenticated;
grant execute on function public.producto_reponer(uuid, integer, integer, boolean, text)  to authenticated;
grant execute on function public.producto_ajustar(uuid, integer, text, text)              to authenticated;
-- Marca del gimnasio (después del cierre general de permisos, como los de Caja).
grant execute on function public.marca_publica()                                          to anon, authenticated;
grant execute on function public.fijar_marca(jsonb, timestamptz)                          to authenticated;

drop trigger if exists auditar_cobros on public.cobros;
create trigger auditar_cobros after insert or update or delete on public.cobros for each row execute function public.auditar('id');
drop trigger if exists auditar_gastos on public.gastos;
create trigger auditar_gastos after insert or update or delete on public.gastos for each row execute function public.auditar('id');
drop trigger if exists auditar_retiros on public.retiros;
create trigger auditar_retiros after insert or update or delete on public.retiros for each row execute function public.auditar('id');
drop trigger if exists auditar_cajas on public.cajas;
create trigger auditar_cajas after insert or update or delete on public.cajas for each row execute function public.auditar('dia');
drop trigger if exists auditar_cajas_reaperturas on public.cajas_reaperturas;
create trigger auditar_cajas_reaperturas after insert or update or delete on public.cajas_reaperturas for each row execute function public.auditar('id');
drop trigger if exists auditar_productos on public.productos;
create trigger auditar_productos after insert or update or delete on public.productos for each row execute function public.auditar('id');

-- ─── Fotos de alumnos y comprobantes (Storage privado) ──────────────────────
-- Son datos personales: los buckets son PRIVADOS (se ven con direcciones firmadas que vencen) y los archivos se llaman
-- con un código al azar, sin DNI. Se guarda una sola referencia por archivo: alumnos.foto, cobros.comprobante o
-- gastos.comprobante. Reemplazar = subir uno nuevo, cambiar la referencia y borrar el viejo (ya sin referencia).
alter table public.cobros add column if not exists comprobante text;
alter table public.gastos add column if not exists comprobante text;
create unique index if not exists alumnos_foto_unica on public.alumnos (foto) where foto is not null;
create unique index if not exists cobros_comprobante_unico on public.cobros (comprobante) where comprobante is not null;
create unique index if not exists gastos_comprobante_unico on public.gastos (comprobante) where comprobante is not null;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('alumnos', 'alumnos', false, 524288, array['image/jpeg']),
       ('comprobantes', 'comprobantes', false, 2097152, array['image/jpeg'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Las reglas de Storage corren con los permisos de quien pide: lo que mira otras tablas va en funciones "security definer".
create or replace function public.archivo_en_uso(p_bucket text, p_ruta text) returns boolean
language sql stable security definer set search_path = public as $$
  select case p_bucket
    when 'alumnos' then exists (select 1 from alumnos where foto = p_ruta)
    when 'comprobantes' then exists (select 1 from cobros where comprobante = p_ruta)
                          or exists (select 1 from gastos where comprobante = p_ruta)
    else true
  end
$$;

-- La pantalla de la puerta ve SOLO la foto de quien acaba de marcar en ella (2 minutos): no puede recorrer las fotos.
create or replace function public.puerta_ve_foto(p_ruta text) returns boolean
language sql stable security definer set search_path = public as $$
  select es_puerta() and exists (
    select 1 from alumnos a join ingresos i on i.dni = a.dni
    where a.foto = p_ruta and i.registrado_por = auth.uid() and i.fecha > now() - interval '2 minutes'
  )
$$;

drop policy if exists fotos_alumnos_ver on storage.objects;
create policy fotos_alumnos_ver on storage.objects for select to authenticated
  using (bucket_id = 'alumnos' and (public.es_personal() or public.puerta_ve_foto(name)));
drop policy if exists fotos_alumnos_subir on storage.objects;
create policy fotos_alumnos_subir on storage.objects for insert to authenticated
  with check (bucket_id = 'alumnos' and public.es_personal());
-- Solo se borra lo que ya nadie referencia.
drop policy if exists fotos_alumnos_borrar on storage.objects;
create policy fotos_alumnos_borrar on storage.objects for delete to authenticated
  using (bucket_id = 'alumnos' and public.es_personal() and not public.archivo_en_uso(bucket_id, name));

-- Comprobantes: los ve el administrador (como los cobros y gastos). Quien cobra puede subir el suyo; y ver y borrar
-- solo los que quedaron sin referencia (para eliminarlos al reemplazar o al borrar un alumno).
drop policy if exists comprobantes_ver on storage.objects;
create policy comprobantes_ver on storage.objects for select to authenticated
  using (bucket_id = 'comprobantes'
         and (public.es_admin() or (public.puede_dar_altas() and not public.archivo_en_uso(bucket_id, name))));
drop policy if exists comprobantes_subir on storage.objects;
create policy comprobantes_subir on storage.objects for insert to authenticated
  with check (bucket_id = 'comprobantes' and public.puede_dar_altas());
drop policy if exists comprobantes_borrar on storage.objects;
create policy comprobantes_borrar on storage.objects for delete to authenticated
  using (bucket_id = 'comprobantes' and public.puede_dar_altas() and not public.archivo_en_uso(bucket_id, name));

-- Corta si el nombre no es de los que genera la app, no está subido o ya es de otro. Interna.
create or replace function public.archivo_validar(p_bucket text, p_ruta text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_ruta !~ '^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}\.jpg$' then raise exception 'Archivo inválido'; end if;
  if not exists (select 1 from storage.objects where bucket_id = p_bucket and name = p_ruta) then
    raise exception 'La foto no se terminó de subir. Probá de nuevo';
  end if;
  if archivo_en_uso(p_bucket, p_ruta) then raise exception 'Esa foto ya está usada'; end if;
end $$;

-- Pone (o quita, con p_ruta null) la foto de un alumno. Devuelve la anterior para que la app la elimine.
create or replace function public.alumno_fijar_foto(p_dni text, p_ruta text) returns text
language plpgsql security definer set search_path = public as $$
declare v_antes text;
begin
  if not es_personal() then raise exception 'No tenés permiso para cambiar fotos'; end if;
  select foto into v_antes from alumnos where dni = p_dni for update;
  if not found then raise exception 'No se encontró el alumno'; end if;
  if p_ruta is not null then perform archivo_validar('alumnos', p_ruta); end if;
  update alumnos set foto = p_ruta where dni = p_dni;
  return v_antes;
end $$;

-- Comprobante de un cobro. El administrador lo pone, cambia o quita en cualquier cobro. Quien tiene permiso de cobrar
-- solo lo agrega a un cobro propio recién hecho y que todavía no tenga. Sin p_cobro se toma el último cobro propio
-- de ese DNI (la renovación y el alta no devuelven el id del cobro). Devuelve el archivo anterior.
create or replace function public.cobro_fijar_comprobante(p_ruta text, p_cobro uuid default null, p_dni text default null) returns text
language plpgsql security definer set search_path = public as $$
declare v_c cobros; v_reciente constant interval := interval '15 minutes';
begin
  if not puede_dar_altas() then raise exception 'No tenés permiso para cargar comprobantes'; end if;
  if p_cobro is not null then
    select * into v_c from cobros where id = p_cobro for update;
  else
    select * into v_c from cobros
     where dni = p_dni and registrado_por = auth.uid() and anulado_en is null and fecha > now() - v_reciente
     order by orden desc limit 1 for update;
  end if;
  if v_c.id is null then raise exception 'No se encontró el cobro'; end if;
  if not es_admin() and (p_ruta is null or v_c.comprobante is not null
       or v_c.registrado_por is distinct from auth.uid() or v_c.fecha <= now() - v_reciente) then
    raise exception 'Solo el administrador puede cambiar ese comprobante';
  end if;
  if p_ruta is not null then perform archivo_validar('comprobantes', p_ruta); end if;
  update cobros set comprobante = p_ruta where id = v_c.id;
  return v_c.comprobante;
end $$;

create or replace function public.gasto_fijar_comprobante(p_gasto uuid, p_ruta text) returns text
language plpgsql security definer set search_path = public as $$
declare v_antes text;
begin
  if not es_admin() then raise exception 'Solo el administrador puede cargar comprobantes de gastos'; end if;
  select comprobante into v_antes from gastos where id = p_gasto for update;
  if not found then raise exception 'No se encontró el gasto'; end if;
  if p_ruta is not null then perform archivo_validar('comprobantes', p_ruta); end if;
  update gastos set comprobante = p_ruta where id = p_gasto;
  return v_antes;
end $$;

revoke execute on function public.archivo_validar(text, text) from public, anon, authenticated;
grant execute on function public.archivo_en_uso(text, text)                       to authenticated;   -- la usan las reglas de Storage
grant execute on function public.puerta_ve_foto(text)                             to authenticated;   -- idem
grant execute on function public.alumno_fijar_foto(text, text)                    to authenticated;
grant execute on function public.cobro_fijar_comprobante(text, uuid, text)        to authenticated;
grant execute on function public.gasto_fijar_comprobante(uuid, text)              to authenticated;
