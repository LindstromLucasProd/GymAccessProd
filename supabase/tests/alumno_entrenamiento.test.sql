-- Tests del guardado de entrenamientos del alumno (forma de los datos, fecha de fin y topes). Corren con: supabase test db.
-- Todo pasa dentro de una transacción que se deshace al final: no deja nada en la base.
begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

insert into public.alumnos (dni, nombre, plan, vence) values
  ('88400001', 'Alumno guardado', 'mensual', public.hoy_gimnasio() + 10);
insert into public.alumno_sesiones (token_hash, dni, creada, expira) values
  (encode(extensions.digest('tok-ent-1', 'sha256'), 'hex'), '88400001', now(), now() + interval '30 days');

-- Helper: guarda un entrenamiento con esos ejercicios y, si se pasa, esa hora de fin.
create function pg_temp.guardar(ej jsonb, fin text default null, id uuid default gen_random_uuid()) returns void language sql as $$
  select public.alumno_guardar_entrenamiento('tok-ent-1', jsonb_build_object(
    'id', id, 'titulo', 'T', 'series', 1, 'volumen', 100, 'minutos', 30, 'fin', fin, 'ejercicios', ej))
$$;
create function pg_temp.ej(n int) returns jsonb language sql as $$
  select coalesce(jsonb_agg(jsonb_build_object('nombre', 'Ej ' || i, 'series', '[[10, 22.5]]'::jsonb)), '[]'::jsonb)
  from generate_series(1, n) i
$$;
create function pg_temp.fecha(p_id uuid) returns timestamptz language sql as $$
  select fecha from public.entrenamientos where id = p_id
$$;

-- 1) Forma de los ejercicios.
select throws_ok($$ select pg_temp.guardar('[null]') $$, 'P0001', 'Entrenamiento inválido', 'rechaza un elemento nulo');
select throws_ok($$ select pg_temp.guardar('[1]') $$, 'P0001', 'Entrenamiento inválido', 'rechaza un elemento que no es objeto');
select throws_ok($$ select pg_temp.guardar('[{"series":"x"}]') $$, 'P0001', 'Entrenamiento inválido', 'rechaza un ejercicio sin nombre');
select throws_ok($$ select pg_temp.guardar('[{"nombre":"A","series":"x"}]') $$, 'P0001', 'Entrenamiento inválido', 'rechaza series que no son un array');
select throws_ok($$ select pg_temp.guardar('[{"nombre":"A","series":[1]}]') $$, 'P0001', 'Entrenamiento inválido', 'rechaza una serie que no es un par');
select throws_ok($$ select pg_temp.guardar('[{"nombre":"A","series":[[10,"x"]]}]') $$, 'P0001', 'Entrenamiento inválido', 'rechaza una serie sin números');
select lives_ok($$ select pg_temp.guardar('[{"nombre":"A","series":[[10,null],[null,null]]}]') $$, 'acepta series sin dato (apps viejas)');

-- 2) Tamaño.
select lives_ok($$ select pg_temp.guardar(pg_temp.ej(120)) $$, 'acepta 120 ejercicios');
select throws_ok($$ select pg_temp.guardar(pg_temp.ej(121)) $$, 'P0001', 'Entrenamiento inválido', 'rechaza 121 ejercicios');
delete from public.entrenamientos where dni = '88400001';

-- 3) Fecha de fin.
select pg_temp.guardar(pg_temp.ej(1), (now() - interval '3 days')::text, 'c1000000-0000-4000-8000-000000000001');
select is(pg_temp.fecha('c1000000-0000-4000-8000-000000000001'), now() - interval '3 days', 'usa la hora de fin de hace 3 días');
select pg_temp.guardar(pg_temp.ej(1), (now() - interval '8 days')::text, 'c1000000-0000-4000-8000-000000000002');
select is(pg_temp.fecha('c1000000-0000-4000-8000-000000000002'), now(), 'una fecha de hace más de 7 días queda como ahora');
select pg_temp.guardar(pg_temp.ej(1), (now() + interval '1 hour')::text, 'c1000000-0000-4000-8000-000000000003');
select is(pg_temp.fecha('c1000000-0000-4000-8000-000000000003'), now(), 'una fecha futura queda como ahora');
select pg_temp.guardar(pg_temp.ej(1), 'cualquier cosa', 'c1000000-0000-4000-8000-000000000004');
select is(pg_temp.fecha('c1000000-0000-4000-8000-000000000004'), now(), 'una fecha ilegible queda como ahora');
delete from public.entrenamientos where dni = '88400001';

-- 4) Tope de 10 alrededor de la fecha del entrenamiento.
select pg_temp.guardar(pg_temp.ej(1), (now() - interval '3 days')::text) from generate_series(1, 10);
select throws_ok(
  $$ select pg_temp.guardar(pg_temp.ej(1), (now() - interval '3 days 2 hours')::text) $$,
  'P0001', 'Ya guardaste 10 entrenamientos hoy: probá mañana', 'fechar hacia atrás no saltea el tope'
);
select lives_ok($$ select pg_temp.guardar(pg_temp.ej(1)) $$, 'el tope de hace 3 días no frena el de hoy');

-- 5) Plan sin días.
select throws_ok(
  $$ select public.alumno_guardar_rutina('tok-ent-1', jsonb_build_object('id', 'c2000000-0000-4000-8000-000000000001', 'titulo', 'Mal',
       'ejercicios', pg_temp.ej(1), 'plan', '{"estado":"publicada"}'::jsonb)) $$,
  'P0001', 'Rutina inválida', 'un plan sin la lista de días se rechaza'
);

select * from finish();
rollback;
