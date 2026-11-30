-- Tests de las rutinas que arma el alumno por días y bloques (columna `plan` de rutinas_alumno). Corren con: supabase test db.
-- Todo pasa dentro de una transacción que se deshace al final: no deja nada en la base.
begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

insert into public.alumnos (dni, nombre, plan, vence) values
  ('88300001', 'Alumno plan', 'mensual', public.hoy_gimnasio() + 10),
  ('88300002', 'Otro alumno', 'mensual', public.hoy_gimnasio() + 10);
insert into public.alumno_sesiones (token_hash, dni, creada, expira) values
  (encode(extensions.digest('tok-plan-1', 'sha256'), 'hex'), '88300001', now(), now() + interval '30 days'),
  (encode(extensions.digest('tok-plan-2', 'sha256'), 'hex'), '88300002', now(), now() + interval '30 days');

-- Helpers: un ejercicio de la lista simple y un plan con N días.
create function pg_temp.ej(n int) returns jsonb language sql as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', 'e' || i, 'nombre', 'Ej ' || i, 'series', 3, 'reps', 10, 'kg', 0,
                                               'fotos', jsonb_build_object('inicio', 'x.jpg'))), '[]'::jsonb)
  from generate_series(1, n) i
$$;
create function pg_temp.plan(dias int) returns jsonb language sql as $$
  select jsonb_build_object('estado', 'publicada', 'version', 1,
    'dias', (select jsonb_agg(jsonb_build_object('nombre', 'Día ' || d, 'bloques', jsonb_build_object(
              'principal', jsonb_build_array(jsonb_build_object('id', 'f' || d, 'ex', 'press_banca', 'series', 4, 'reps', '6–8',
                                                               'carga', 'RIR 2', 'descanso', 120, 'tecnica', 'drop', 'nota', 'Lento', 'alt', '[]'::jsonb)))))
             from generate_series(1, dias) d))
$$;

-- 1) Lista simple, como antes: sin plan.
select lives_ok(
  $$ select public.alumno_guardar_rutina('tok-plan-1', jsonb_build_object('id', 'b1000000-0000-4000-8000-000000000001', 'titulo', 'Simple', 'ejercicios', pg_temp.ej(3))) $$,
  'se sigue pudiendo guardar una rutina de lista simple'
);
select ok((select plan is null from public.rutinas_alumno where id = 'b1000000-0000-4000-8000-000000000001'), 'la lista simple queda sin plan');
select throws_ok(
  $$ select public.alumno_guardar_rutina('tok-plan-1', jsonb_build_object('id', 'b1000000-0000-4000-8000-000000000009', 'titulo', 'Larga', 'ejercicios', pg_temp.ej(31))) $$,
  'P0001', 'La rutina debe tener entre 1 y 30 ejercicios', 'la lista simple sigue con tope de 30 ejercicios'
);

-- 2) Con plan: se guarda entero, sin fotos en la lista simple, y admite un Día 1 más largo.
select lives_ok(
  $$ select public.alumno_guardar_rutina('tok-plan-1', jsonb_build_object('id', 'b1000000-0000-4000-8000-000000000002', 'titulo', 'Por días',
       'ejercicios', pg_temp.ej(40), 'plan', pg_temp.plan(3))) $$,
  'se guarda una rutina por días y bloques con 40 filas en el Día 1'
);
select is((select jsonb_array_length(plan -> 'dias') from public.rutinas_alumno where id = 'b1000000-0000-4000-8000-000000000002'), 3, 'el plan guarda los 3 días');
select is((select plan #>> '{dias,0,bloques,principal,0,tecnica}' from public.rutinas_alumno where id = 'b1000000-0000-4000-8000-000000000002'),
          'drop', 'el plan guarda la técnica de cada fila');
select ok((select not exists (select 1 from jsonb_array_elements(ejercicios) e where e ? 'fotos') from public.rutinas_alumno
           where id = 'b1000000-0000-4000-8000-000000000002'), 'la lista simple se guarda sin fotos');
select throws_ok(
  $$ select public.alumno_guardar_rutina('tok-plan-1', jsonb_build_object('id', 'b1000000-0000-4000-8000-000000000003', 'titulo', 'Mal',
       'ejercicios', pg_temp.ej(2), 'plan', jsonb_build_object('dias', '[]'::jsonb))) $$,
  'P0001', 'Rutina inválida', 'un plan sin días se rechaza'
);
select throws_ok(
  $$ select public.alumno_guardar_rutina('tok-plan-1', jsonb_build_object('id', 'b1000000-0000-4000-8000-000000000004', 'titulo', 'Mal',
       'ejercicios', pg_temp.ej(2), 'plan', pg_temp.plan(8))) $$,
  'P0001', 'Rutina inválida', 'un plan con más de 7 días se rechaza'
);

-- 3) Volver a guardarla como lista simple le saca el plan.
select public.alumno_guardar_rutina('tok-plan-1', jsonb_build_object('id', 'b1000000-0000-4000-8000-000000000002', 'titulo', 'Por días', 'ejercicios', pg_temp.ej(2)));
select ok((select plan is null from public.rutinas_alumno where id = 'b1000000-0000-4000-8000-000000000002'), 'guardar sin plan lo borra');

-- 4) La app del alumno recibe el plan; otro alumno no puede pisar la rutina.
select public.alumno_guardar_rutina('tok-plan-1', jsonb_build_object('id', 'b1000000-0000-4000-8000-000000000002', 'titulo', 'Por días',
  'ejercicios', pg_temp.ej(2), 'plan', pg_temp.plan(2)));
select is(
  (select json_array_length((r -> 'plan' -> 'dias')::json) from json_array_elements(public.alumno_datos('tok-plan-1') -> 'mis_rutinas') r
    where r ->> 'id' = 'b1000000-0000-4000-8000-000000000002'),
  2, 'alumno_datos devuelve el plan de sus rutinas'
);
select throws_ok(
  $$ select public.alumno_guardar_rutina('tok-plan-2', jsonb_build_object('id', 'b1000000-0000-4000-8000-000000000002', 'titulo', 'Ajena',
       'ejercicios', pg_temp.ej(1), 'plan', pg_temp.plan(1))) $$,
  'P0001', 'Rutina inválida', 'otro alumno no puede pisar la rutina'
);
select throws_ok(
  $$ select public.alumno_guardar_rutina('token-que-no-existe', jsonb_build_object('id', 'b1000000-0000-4000-8000-000000000005', 'titulo', 'X',
       'ejercicios', pg_temp.ej(1), 'plan', pg_temp.plan(1))) $$,
  NULL, NULL, 'sin sesión no se guarda nada'
);

select * from finish();
rollback;
