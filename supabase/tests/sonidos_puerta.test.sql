-- Tests de los sonidos de la puerta. Corren con: supabase test db  (necesita `supabase start`).
-- Todo pasa dentro de una transacción que se deshace al final: no deja nada en la base.
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

insert into auth.users (id, email, aud, role) values
  ('c1000000-0000-4000-8000-000000000001', 'admin.sonido@test.local', 'authenticated', 'authenticated'),
  ('c1000000-0000-4000-8000-000000000002', 'entrenador.sonido@test.local', 'authenticated', 'authenticated'),
  ('c1000000-0000-4000-8000-000000000003', 'puerta.sonido@test.local', 'authenticated', 'authenticated');
insert into public.personal (usuario_id, nombre, rol, email) values
  ('c1000000-0000-4000-8000-000000000001', 'Admin', 'administrador', 'admin.sonido@test.local'),
  ('c1000000-0000-4000-8000-000000000002', 'Entrenador', 'personal', 'entrenador.sonido@test.local');
insert into public.puertas (usuario_id, nombre) values ('c1000000-0000-4000-8000-000000000003', 'Puerta');
update public.gimnasio set sonido_aceptado = 'campanita', sonido_rechazado = 'chicharra';

-- 1) La clave pública no lee ni cambia.
select ok(not has_function_privilege('anon', 'public.sonidos_puerta()', 'execute'), 'anon no ejecuta sonidos_puerta');
select ok(
  not has_function_privilege('anon', 'public.fijar_sonidos_puerta(text,text)', 'execute'),
  'anon no ejecuta fijar_sonidos_puerta');

-- 2) La cuenta de la puerta lee, pero no cambia.
select set_config('request.jwt.claims', '{"sub":"c1000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
set local role authenticated;
select is(public.sonidos_puerta() ->> 'aceptado', 'campanita', 'la puerta lee el sonido de aceptado');
select is(public.sonidos_puerta() ->> 'rechazado', 'chicharra', 'la puerta lee el sonido de rechazado');
select throws_ok(
  $$ select public.fijar_sonidos_puerta('escalera', 'bajada') $$,
  'Solo el administrador puede cambiar los sonidos de la puerta', 'la puerta no cambia los sonidos');
reset role;

-- 3) El entrenador tampoco.
select set_config('request.jwt.claims', '{"sub":"c1000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
set local role authenticated;
select throws_ok(
  $$ select public.fijar_sonidos_puerta('escalera', 'bajada') $$,
  'Solo el administrador puede cambiar los sonidos de la puerta', 'el entrenador no cambia los sonidos');
reset role;

-- 4) El administrador cambia, dentro de la lista.
select set_config('request.jwt.claims', '{"sub":"c1000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
set local role authenticated;
select lives_ok($$ select public.fijar_sonidos_puerta('escalera', 'silencio') $$, 'el administrador cambia los sonidos');
select is(public.sonidos_puerta() ->> 'aceptado', 'escalera', 'queda el nuevo de aceptado');
select is(public.sonidos_puerta() ->> 'rechazado', 'silencio', 'queda el nuevo de rechazado');
select throws_ok($$ select public.fijar_sonidos_puerta('chicharra', 'bajada') $$, 'Sonido no válido', 'no acepta uno de la otra lista');
select throws_ok($$ select public.fijar_sonidos_puerta('escalera', null) $$, 'Sonido no válido', 'no acepta vacío');
reset role;

select * from finish();
rollback;
