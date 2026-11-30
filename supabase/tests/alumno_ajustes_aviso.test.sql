-- Tests de las preferencias de aviso (sonido, vibración, pantalla) y del modo de descanso de los ajustes del alumno.
-- Corren con: supabase test db. Todo pasa dentro de una transacción que se deshace al final: no deja nada en la base.
begin;
create extension if not exists pgtap with schema extensions;
select plan(26);

insert into public.alumnos (dni, nombre, plan, vence) values
  ('88400002', 'Alumno ajustes', 'mensual', public.hoy_gimnasio() + 10),
  ('88400003', 'Alumno sin ajustes', 'mensual', public.hoy_gimnasio() + 10);
insert into public.alumno_sesiones (token_hash, dni, creada, expira) values
  (encode(extensions.digest('tok-aj-1', 'sha256'), 'hex'), '88400002', now(), now() + interval '30 days');

-- 1) Columnas: no pueden quedar vacías.
select col_not_null('public', 'alumno_ajustes', 'sonido', 'sonido no admite null');
select col_not_null('public', 'alumno_ajustes', 'vibracion', 'vibracion no admite null');
select col_not_null('public', 'alumno_ajustes', 'pantalla', 'pantalla no admite null');
select col_not_null('public', 'alumno_ajustes', 'descanso_modo', 'descanso_modo no admite null');

-- 2) Valores por defecto (en la tabla, sin pasar por la función).
insert into public.alumno_ajustes (dni) values ('88400003');
select is((select descanso_modo from public.alumno_ajustes where dni = '88400003'), 'completa', 'descanso_modo por defecto es completa');
select is((select sonido and vibracion and pantalla from public.alumno_ajustes where dni = '88400003'), true, 'sonido, vibracion y pantalla por defecto son true');

-- 3) Guardar sin las claves nuevas deja los valores por defecto.
select lives_ok($$ select public.alumno_guardar_ajustes('tok-aj-1', '{}'::jsonb) $$, 'guardar sin las claves nuevas no falla');
select is((select sonido from public.alumno_ajustes where dni = '88400002'), true, 'sin la clave, sonido queda true');
select is((select descanso_modo from public.alumno_ajustes where dni = '88400002'), 'completa', 'sin la clave, descanso_modo queda completa');

-- 4) Guardar valores distintos y leerlos de vuelta de la tabla.
select lives_ok(
  $$ select public.alumno_guardar_ajustes('tok-aj-1', '{"sonido":false,"vibracion":false,"pantalla":false,"descanso_modo":"barra"}'::jsonb) $$,
  'guarda sonido, vibración, pantalla y descanso en barra'
);
select is((select sonido from public.alumno_ajustes where dni = '88400002'), false, 'guarda sonido false');
select is((select vibracion from public.alumno_ajustes where dni = '88400002'), false, 'guarda vibracion false');
select is((select pantalla from public.alumno_ajustes where dni = '88400002'), false, 'guarda pantalla false');
select is((select descanso_modo from public.alumno_ajustes where dni = '88400002'), 'barra', 'guarda descanso_modo barra');

-- 5) Actualizar solo la unidad no pisa las preferencias.
select lives_ok($$ select public.alumno_guardar_ajustes('tok-aj-1', '{"unidad":"lb"}'::jsonb) $$, 'actualizar solo la unidad no falla');
select is((select unidad from public.alumno_ajustes where dni = '88400002'), 'lb', 'la unidad se actualizó');
select is((select sonido from public.alumno_ajustes where dni = '88400002'), false, 'actualizar solo la unidad no pisa sonido false');
select is((select descanso_modo from public.alumno_ajustes where dni = '88400002'), 'barra', 'actualizar solo la unidad no pisa descanso_modo barra');

-- 6) Un modo de descanso inválido se rechaza y no cambia nada.
select throws_ok(
  $$ select public.alumno_guardar_ajustes('tok-aj-1', '{"descanso_modo":"otro"}'::jsonb) $$,
  'P0001', 'Dato inválido', 'descanso_modo "otro" tira error'
);
select is((select descanso_modo from public.alumno_ajustes where dni = '88400002'), 'barra', 'tras el error, descanso_modo sigue en barra');

-- 7) Los datos del alumno devuelven las preferencias dentro de 'ajustes'.
select is(public.alumno_datos('tok-aj-1')::jsonb -> 'ajustes' ->> 'sonido', 'false', 'alumno_datos devuelve sonido');
select is(public.alumno_datos('tok-aj-1')::jsonb -> 'ajustes' ->> 'vibracion', 'false', 'alumno_datos devuelve vibracion');
select is(public.alumno_datos('tok-aj-1')::jsonb -> 'ajustes' ->> 'pantalla', 'false', 'alumno_datos devuelve pantalla');
select is(public.alumno_datos('tok-aj-1')::jsonb -> 'ajustes' ->> 'descanso_modo', 'barra', 'alumno_datos devuelve descanso_modo');

-- 8) Las restricciones de la tabla también protegen los datos.
select throws_ok(
  $$ update public.alumno_ajustes set sonido = null where dni = '88400002' $$,
  '23502', null, 'la tabla no admite sonido null'
);
select throws_ok(
  $$ update public.alumno_ajustes set descanso_modo = 'otro' where dni = '88400002' $$,
  '23514', null, 'la tabla no admite un descanso_modo fuera de completa o barra'
);

select * from finish();
rollback;
