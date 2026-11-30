-- Tests de las carpetas de rutinas. Corren con: supabase test db  (necesita `supabase start`).
-- Todo pasa dentro de una transacción que se deshace al final: no deja nada en la base.
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

insert into auth.users (id, email, aud, role) values
  ('c1000000-0000-4000-8000-000000000001', 'personal.carp@test.local', 'authenticated', 'authenticated'),
  ('c1000000-0000-4000-8000-000000000002', 'nadie.carp@test.local', 'authenticated', 'authenticated');
insert into public.personal (usuario_id, nombre, rol, email) values
  ('c1000000-0000-4000-8000-000000000001', 'Personal Carpetas', 'personal', 'personal.carp@test.local');

-- 1) El personal arma carpetas y rutinas dentro de ellas.
select set_config('request.jwt.claims', '{"sub":"c1000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
set local role authenticated;
select lives_ok(
  $$ insert into public.carpetas_rutinas (id, nombre, color) values ('d1000000-0000-4000-8000-000000000001', 'Pierna', 'fue') $$,
  'el personal crea una carpeta'
);
select lives_ok(
  $$ insert into public.rutinas (id, titulo, carpeta_id) values ('d2000000-0000-4000-8000-000000000001', 'Pierna completa', 'd1000000-0000-4000-8000-000000000001') $$,
  'una rutina se guarda dentro de la carpeta'
);
select is((select count(*)::int from public.rutinas where carpeta_id = 'd1000000-0000-4000-8000-000000000001'), 1, 'la carpeta tiene su rutina');

-- 2) Reglas del nombre y del color.
select throws_ok(
  $$ insert into public.carpetas_rutinas (nombre, color) values ('   ', 'hip') $$,
  '23514', NULL, 'el nombre no puede quedar vacío'
);
select throws_ok(
  $$ insert into public.carpetas_rutinas (nombre, color) values (repeat('x', 41), 'hip') $$,
  '23514', NULL, 'el nombre tiene hasta 40 letras'
);
select throws_ok(
  $$ insert into public.carpetas_rutinas (nombre, color) values ('Brazos', 'fucsia') $$,
  '23514', NULL, 'el color tiene que ser uno de la paleta'
);

-- 3) Mover una rutina a otra carpeta y dejarla sin carpeta.
insert into public.carpetas_rutinas (id, nombre, color) values ('d1000000-0000-4000-8000-000000000002', 'Torso', 'hip');
update public.rutinas set carpeta_id = 'd1000000-0000-4000-8000-000000000002' where id = 'd2000000-0000-4000-8000-000000000001';
select is((select carpeta_id::text from public.rutinas where id = 'd2000000-0000-4000-8000-000000000001'), 'd1000000-0000-4000-8000-000000000002', 'la rutina se mueve a otra carpeta');

-- 4) Borrar la carpeta no borra la rutina: queda sin carpeta.
delete from public.carpetas_rutinas where id = 'd1000000-0000-4000-8000-000000000002';
select is((select count(*)::int from public.rutinas where id = 'd2000000-0000-4000-8000-000000000001'), 1, 'borrar la carpeta no borra la rutina');
select ok((select carpeta_id is null from public.rutinas where id = 'd2000000-0000-4000-8000-000000000001'), 'la rutina queda sin carpeta');

-- 5) Quien no es del personal no ve ni toca las carpetas.
reset role;
select set_config('request.jwt.claims', '{"sub":"c1000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
set local role authenticated;
select is((select count(*)::int from public.carpetas_rutinas), 0, 'quien no es del personal no ve carpetas');
select throws_ok(
  $$ insert into public.carpetas_rutinas (nombre, color) values ('Intrusa', 'hip') $$,
  '42501', NULL, 'quien no es del personal no puede crear carpetas'
);

select * from finish();
rollback;
