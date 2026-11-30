-- Tests de la baja, reactivación y borrado de alumnos. Corren con: supabase test db  (necesita `supabase start`).
-- Todo pasa dentro de una transacción que se deshace al final: no deja nada en la base.
begin;
create extension if not exists pgtap with schema extensions;
select plan(28);

insert into auth.users (id, email, aud, role) values
  ('b1000000-0000-4000-8000-000000000001', 'admin.baja@test.local', 'authenticated', 'authenticated'),
  ('b1000000-0000-4000-8000-000000000002', 'sinalta.baja@test.local', 'authenticated', 'authenticated'),
  ('b1000000-0000-4000-8000-000000000003', 'conalta.baja@test.local', 'authenticated', 'authenticated');
insert into public.personal (usuario_id, nombre, rol, email, puede_alta) values
  ('b1000000-0000-4000-8000-000000000001', 'Admin', 'administrador', 'admin.baja@test.local', false),
  ('b1000000-0000-4000-8000-000000000002', 'Sin alta', 'personal', 'sinalta.baja@test.local', false),
  ('b1000000-0000-4000-8000-000000000003', 'Con alta', 'personal', 'conalta.baja@test.local', true);

insert into public.alumnos (dni, nombre, apellido, plan, vence)
values ('88300001', 'Ana', 'Baja', 'mensual', public.hoy_gimnasio() + 10);
insert into public.alumno_acceso (dni, pin_hash, ultimo_ingreso) values ('88300001', extensions.crypt('482913', extensions.gen_salt('bf', 4)), now());
insert into public.alumno_sesiones (token_hash, dni, expira) values ('tok-baja', '88300001', now() + interval '80 days');
insert into public.entrenamientos (dni, titulo, series, volumen, minutos) values ('88300001', 'Pierna', 3, 100, 30);
insert into public.ingresos (dni, resultado) values ('88300001', 'permitido');

-- Una cuota cobrada en efectivo (queda un cobro y un pago a su nombre).
select set_config('request.jwt.claims', '{"sub":"b1000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
set local role authenticated;
select public.registrar_cobro('88300001', 'mensual', 'efectivo', (select precio from public.listar_planes() where id = 'mensual'));
reset role;
create table public._t_plata as select id as pago, cobro_id, monto from public.pagos where dni = '88300001';

-- 1) Permisos.
select ok(not has_function_privilege('anon', 'public.alumno_dar_de_baja(text)', 'execute'), 'anon no ejecuta alumno_dar_de_baja');
select ok(not has_function_privilege('anon', 'public.alumno_reactivar(text)', 'execute'), 'anon no ejecuta alumno_reactivar');
select ok(not has_function_privilege('anon', 'public.alumno_borrar(text)', 'execute'), 'anon no ejecuta alumno_borrar');
select set_config('request.jwt.claims', '{"sub":"b1000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
set local role authenticated;
select throws_ok($$ select public.alumno_dar_de_baja('88300001') $$, 'No tenés permiso para dar de baja alumnos', 'sin permiso de altas no se da de baja');
select throws_ok($$ select public.alumno_reactivar('88300001') $$, 'No tenés permiso para reactivar alumnos', 'sin permiso de altas no se reactiva');
select throws_ok($$ select public.alumno_borrar('88300001') $$, 'No tenés permiso para borrar alumnos', 'sin permiso de altas no se borra');
reset role;

-- 2) Baja (entrenador con permiso).
select set_config('request.jwt.claims', '{"sub":"b1000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
set local role authenticated;
select lives_ok($$ select public.alumno_dar_de_baja('88300001') $$, 'el entrenador con permiso da de baja');
select throws_ok($$ select public.alumno_dar_de_baja('88300001') $$, 'No se encontró el alumno o ya está dado de baja', 'no se da de baja dos veces');
select throws_ok($$ select public.alumno_generar_codigo('88300001') $$, 'No se encontró el alumno', 'no se le genera un código');
select is((select estado from public.alumno_generar_codigos(array['88300001'])), 'no_existe', 'tampoco en la generación masiva');
select throws_ok($$ select public.registrar_cobro('88300001', 'mensual', 'efectivo', 32000) $$, 'Ese alumno está dado de baja: reactivalo para cobrarle', 'no se le renueva la cuota');
select throws_ok(
  $$ select public.cobrar('{"dni":"88300001","cuota":{"plan":"mensual","precio":32000},"pagos":[]}') $$,
  'Ese alumno está dado de baja: reactivalo para cobrarle', 'no se le cobra en el mostrador');
select throws_ok(
  $$ select public.alta_alumno('88300001', 'Ana', '', 'mensual', 'efectivo', p_apellido => 'Baja') $$,
  'Ese alumno está dado de baja: reactivalo desde su ficha', 'el alta con su DNI avisa que está de baja');
select is(public.puerta_ingreso('88300001') ->> 'resultado', 'no_registrado', 'la puerta no lo reconoce');
reset role;
select ok((select baja is not null from public.alumnos where dni = '88300001'), 'queda marcado con la fecha de baja');
select is(
  (select count(*)::int from public.alumno_acceso where dni = '88300001') + (select count(*)::int from public.alumno_sesiones where dni = '88300001'),
  0, 'pierde el PIN y las sesiones');
select is((select count(*)::int from public.pagos where dni = '88300001'), 1, 'sus pagos siguen a su nombre');
select is((select count(*)::int from public.entrenamientos where dni = '88300001'), 1, 'su historial se conserva');

-- 3) Reactivación.
set local role authenticated;
select lives_ok($$ select public.alumno_reactivar('88300001') $$, 'se reactiva');
select throws_ok($$ select public.alumno_reactivar('88300001') $$, 'No se encontró un alumno dado de baja con ese DNI', 'no se reactiva a un activo');
reset role;
select ok((select baja is null from public.alumnos where dni = '88300001'), 'vuelve a estar activo');

-- 4) Borrado: la plata queda, sin nombre. Con la caja del día cerrada también (no cambia el arqueo).
insert into public.cajas (dia, cerrada_en, contado) values (public.hoy_gimnasio(), now(), 0)
on conflict (dia) do update set cerrada_en = now(), contado = 0;
set local role authenticated;
select lives_ok($$ select public.alumno_borrar('88300001') $$, 'se borra aunque tenga pagos en efectivo de una caja cerrada');
select throws_ok($$ select public.alumno_borrar('88300001') $$, 'No se encontró el alumno', 'borrar un DNI que no está da error');
reset role;
select is((select count(*)::int from public.alumnos where dni = '88300001'), 0, 'la ficha ya no está');
select is(
  (select count(*)::int from public.entrenamientos where dni = '88300001') + (select count(*)::int from public.ingresos where dni = '88300001'),
  0, 'se van sus entrenamientos e ingresos');
select ok(
  (select p.dni is null and p.monto = t.monto and not p.anulado from public.pagos p join public._t_plata t on t.pago = p.id),
  'el pago queda, con el mismo monto y sin DNI');
select ok(
  (select c.dni is null and c.anulado_en is null from public.cobros c join public._t_plata t on t.cobro_id = c.id),
  'el cobro queda sin DNI');
set local role authenticated;
select lives_ok(
  $$ select public.alta_alumno('88300001', 'Ana', '', 'mensual', 'transferencia', p_apellido => 'Baja') $$,
  'después de borrado, el DNI se puede dar de alta de nuevo');
reset role;

select * from finish();
rollback;
