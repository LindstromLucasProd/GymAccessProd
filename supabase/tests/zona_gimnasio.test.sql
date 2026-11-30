-- Tests de la zona horaria del gimnasio. Corren con: supabase test db  (necesita `supabase start`).
-- Todo pasa dentro de una transacción que se deshace al final: no deja nada en la base.
begin;
create extension if not exists pgtap with schema extensions;
select plan(20);

-- 1) La tabla tiene RLS y la fila inicial vale Argentina.
select ok(
  (select relrowsecurity from pg_class where oid = 'public.gimnasio'::regclass),
  'RLS habilitado en gimnasio'
);
select is(
  (select zona_horaria from public.gimnasio where id = true),
  'America/Argentina/Buenos_Aires',
  'la fila inicial vale Argentina'
);

-- 2) La clave pública puede leer la zona y usar hoy_gimnasio() (la puerta lo necesita sin sesión).
set local role anon;
select is(public.zona_gimnasio(), 'America/Argentina/Buenos_Aires', 'anon puede ejecutar zona_gimnasio()');
select is(
  public.hoy_gimnasio(),
  (now() at time zone 'America/Argentina/Buenos_Aires')::date,
  'anon puede ejecutar hoy_gimnasio()'
);
reset role;

-- Cuentas de prueba: un administrador y un entrenador (rol 'personal').
insert into auth.users (id, email, aud, role) values
  ('11111111-1111-4111-8111-111111111111', 'admin.zona@test.local', 'authenticated', 'authenticated'),
  ('22222222-2222-4222-8222-222222222222', 'entrenador.zona@test.local', 'authenticated', 'authenticated');
insert into public.personal (usuario_id, nombre, rol, email) values
  ('11111111-1111-4111-8111-111111111111', 'Admin de prueba', 'administrador', 'admin.zona@test.local'),
  ('22222222-2222-4222-8222-222222222222', 'Entrenador de prueba', 'personal', 'entrenador.zona@test.local');
-- Los datos de prueba traen cajas cerradas, que impedirían cambiar la zona (se borran solo dentro de esta transacción).
delete from public.cajas;

-- 3) El administrador cambia la zona.
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);
set local role authenticated;
select is(public.zona_gimnasio(), 'America/Argentina/Buenos_Aires', 'authenticated puede ejecutar zona_gimnasio()');
select is(
  public.hoy_gimnasio(),
  (now() at time zone public.zona_gimnasio())::date,
  'antes del cambio, hoy_gimnasio() es la fecha en la zona guardada'
);
select is(public.fijar_zona_gimnasio('Europe/Madrid'), 'Europe/Madrid', 'el administrador cambia la zona a Madrid');
select is(public.zona_gimnasio(), 'Europe/Madrid', 'zona_gimnasio() devuelve la zona nueva');
select is(
  public.hoy_gimnasio(),
  (now() at time zone public.zona_gimnasio())::date,
  'después del cambio, hoy_gimnasio() sigue la zona nueva'
);
select throws_ok(
  $$ select public.fijar_zona_gimnasio('Asia/Tokyo') $$,
  'Zona horaria no válida',
  'el administrador no puede fijar una zona fuera de la lista'
);

-- 4) El entrenador no cambia la zona.
select set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}', true);
select throws_ok(
  $$ select public.fijar_zona_gimnasio('America/Lima') $$,
  'Solo el administrador puede cambiar la zona horaria',
  'el entrenador (personal) no puede cambiar la zona'
);
reset role;

-- 5) La clave pública no cambia la zona.
select set_config('request.jwt.claims', '', true);
set local role anon;
select throws_ok(
  $$ select public.fijar_zona_gimnasio('America/Lima') $$,
  'permission denied for function fijar_zona_gimnasio',
  'anon no puede cambiar la zona'
);
reset role;

-- 6) Los intentos fallidos no movieron la zona y nadie escribe la tabla directo.
select is(public.zona_gimnasio(), 'Europe/Madrid', 'tras los rechazos la zona sigue en Madrid');
select throws_ok(
  $$ update public.gimnasio set zona_horaria = 'Asia/Tokyo' $$,
  'new row for relation "gimnasio" violates check constraint "gimnasio_zona_valida"',
  'el check de la tabla rechaza zonas fuera de la lista'
);
set local role authenticated;
select throws_ok(
  $$ update public.gimnasio set zona_horaria = 'Europe/Madrid' $$,
  'permission denied for table gimnasio',
  'authenticated no escribe la tabla gimnasio directo'
);
reset role;

-- 7) Volver a correr el alta inicial no pisa la zona elegida.
insert into public.gimnasio (id) values (true) on conflict do nothing;
select is(public.zona_gimnasio(), 'Europe/Madrid', 're-correr el alta inicial no pisa la zona elegida');

-- 8) Con una caja cerrada la zona no cambia: un pago ya arqueado podría pasar a otro día.
insert into public.cajas (dia, esperado, contado, cerrada_en) values (public.hoy_gimnasio() - 1, 1000, 1000, now());
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);
set local role authenticated;
select throws_ok(
  $$ select public.fijar_zona_gimnasio('America/Lima') $$,
  'No se puede cambiar la zona horaria porque ya hay cajas cerradas: sus movimientos podrían pasar a otro día y contarse en dos arqueos.',
  'con una caja cerrada no se cambia la zona'
);
select is(public.zona_gimnasio(), 'Europe/Madrid', 'tras el rechazo la zona sigue igual');
select is(public.fijar_zona_gimnasio('Europe/Madrid'), 'Europe/Madrid', 'volver a guardar la misma zona no falla');
reset role;
update public.cajas set cerrada_en = null, esperado = null, contado = null;
set local role authenticated;
select is(public.fijar_zona_gimnasio('America/Lima'), 'America/Lima', 'sin cajas cerradas la zona se puede cambiar');
reset role;

select * from finish();
rollback;
