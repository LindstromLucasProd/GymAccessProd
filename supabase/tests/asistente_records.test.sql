-- Tests de las herramientas del asistente (récords, historial y resumen). Corren con: supabase test db  (necesita `supabase start`).
-- Todo pasa dentro de una transacción que se deshace al final: no deja nada en la base.
begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

insert into public.alumnos (dni, nombre, plan, vence) values ('70000001', 'Ana', 'mensual', current_date + 30), ('70000002', 'Beto', 'mensual', current_date + 30);
insert into public.alumno_sesiones (token_hash, dni, expira) values
  (encode(extensions.digest(repeat('a', 64), 'sha256'), 'hex'), '70000001', now() + interval '1 hour'),
  (encode(extensions.digest(repeat('b', 64), 'sha256'), 'hex'), '70000002', now() + interval '1 hour');

-- Ana: dos sesiones de press banca y una de sentadilla. Una serie mal formada que se tiene que ignorar.
insert into public.entrenamientos (dni, titulo, fecha, series, volumen, minutos, ejercicios) values
  ('70000001', 'Pecho', now() - interval '3 days', 3, 0, 40,
   '[{"nombre":"Press banca plano","series":[[10,60],[8,70],[5,80]]},{"nombre":"Sentadilla","series":[[5,100]]}]'),
  ('70000001', 'Pecho', now() - interval '1 day', 3, 0, 40,
   '[{"nombre":"Press banca plano","series":[[12,60],[3,80],["x",500],[1,0]]}]');
-- Beto levanta más, pero Ana nunca lo tiene que ver.
insert into public.entrenamientos (dni, titulo, series, volumen, minutos, ejercicios) values
  ('70000002', 'Pecho', 1, 0, 30, '[{"nombre":"Press banca plano","series":[[5,150]]}]');

set local role anon;

select ok(public.alumno_records(repeat('c', 64), 'press') is null, 'con un token que no vale no devuelve nada');
select is(json_array_length(public.alumno_records(repeat('a', 64), 'press banca')), 1, 'encuentra el ejercicio por parte del nombre');
select is(public.alumno_records(repeat('a', 64), 'BANCA press') -> 0 ->> 'ejercicio', 'Press banca plano', 'sin importar mayúsculas ni el orden de las palabras');
select is(public.alumno_records(repeat('a', 64), 'press banca') -> 0 -> 'mayor_peso' ->> 'kg', '80', 'mayor peso: 80 kg');
select is(public.alumno_records(repeat('a', 64), 'press banca') -> 0 -> 'mayor_peso' ->> 'reps', '5', 'con el empate en peso gana la serie con más reps');
select is(public.alumno_records(repeat('a', 64), 'press banca') -> 0 -> 'mejor_1rm_estimado' ->> 'kg', '93.3', '1RM estimado (Epley) de 80 × 5');
select is(public.alumno_records(repeat('a', 64), 'press banca') -> 0 -> 'mas_reps' ->> 'reps', '12', 'más repeticiones en una serie');
select is((public.alumno_records(repeat('a', 64), 'press banca') -> 0 ->> 'sesiones')::int, 2, 'cuenta las sesiones');
select is(public.alumno_records(repeat('b', 64), 'press banca') -> 0 -> 'mayor_peso' ->> 'kg', '150', 'cada alumno ve solo sus récords');
select is(public.alumno_records(repeat('a', 64), 'remo')::text, '[]', 'un ejercicio que no hizo devuelve lista vacía');
select is(json_array_length(public.alumno_ejercicios(repeat('a', 64))), 2, 'lista los ejercicios que hizo');
select is(json_array_length(public.alumno_historial_ejercicio(repeat('a', 64), 'press banca', 1)), 1, 'el historial respeta el límite');
select is(public.alumno_historial_ejercicio(repeat('a', 64), 'press banca', 1) -> 0 -> 'series' -> 0 ->> 0, '12', 'el historial empieza por la sesión más reciente');
select is((public.alumno_resumen_periodo(repeat('a', 64), current_date - 7, current_date) ->> 'entrenamientos')::int, 2, 'resumen del período');
select ok(public.alumno_resumen_periodo(repeat('a', 64), current_date, current_date - 1) ->> 'error' is not null, 'un período al revés da error');
select throws_ok($$ select * from public.alumno_series('70000002') $$, '42501', NULL, 'la función interna (lee por DNI) no se puede llamar de afuera');

select * from finish();
rollback;
