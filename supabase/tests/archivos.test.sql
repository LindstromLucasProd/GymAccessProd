-- Tests de las fotos de alumnos y los comprobantes. Corren con: supabase test db  (necesita `supabase start`).
-- Todo pasa dentro de una transacción que se deshace al final: no deja nada en la base.
begin;
create extension if not exists pgtap with schema extensions;
select plan(33);

insert into auth.users (id, email, aud, role) values
  ('d1000000-0000-4000-8000-000000000001', 'admin.fotos@test.local', 'authenticated', 'authenticated'),
  ('d1000000-0000-4000-8000-000000000002', 'sinalta.fotos@test.local', 'authenticated', 'authenticated'),
  ('d1000000-0000-4000-8000-000000000003', 'conalta.fotos@test.local', 'authenticated', 'authenticated'),
  ('d1000000-0000-4000-8000-000000000004', 'puerta.fotos@test.local', 'authenticated', 'authenticated');
insert into public.personal (usuario_id, nombre, rol, email, puede_alta) values
  ('d1000000-0000-4000-8000-000000000001', 'Admin', 'administrador', 'admin.fotos@test.local', false),
  ('d1000000-0000-4000-8000-000000000002', 'Sin alta', 'personal', 'sinalta.fotos@test.local', false),
  ('d1000000-0000-4000-8000-000000000003', 'Con alta', 'personal', 'conalta.fotos@test.local', true);
insert into public.puertas (usuario_id, nombre) values ('d1000000-0000-4000-8000-000000000004', 'Puerta');
insert into public.alumnos (dni, nombre, apellido, plan, vence) values
  ('88400001', 'Ana', 'Foto', 'mensual', public.hoy_gimnasio() + 10),
  ('88400002', 'Beto', 'Foto', 'mensual', public.hoy_gimnasio() + 10);

-- 1) Permisos y buckets.
select ok(not has_function_privilege('anon', 'public.alumno_fijar_foto(text,text)', 'execute'), 'anon no pone fotos');
select ok(not has_function_privilege('anon', 'public.cobro_fijar_comprobante(text,uuid,text)', 'execute'), 'anon no carga comprobantes');
select ok(not has_function_privilege('anon', 'public.gasto_fijar_comprobante(uuid,text)', 'execute'), 'anon no carga facturas');
select ok(not has_function_privilege('authenticated', 'public.archivo_validar(text,text)', 'execute'), 'archivo_validar es interna');
select is((select count(*)::int from storage.buckets where id in ('alumnos', 'comprobantes') and not public), 2, 'los buckets son privados');

-- 2) Foto del alumno: cualquiera del personal.
select set_config('request.jwt.claims', '{"sub":"d1000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
set local role authenticated;
select throws_ok(
  $$ select public.alumno_fijar_foto('88400001', 'aaaaaaaa-0000-4000-8000-000000000001.jpg') $$,
  'La foto no se terminó de subir. Probá de nuevo', 'no se referencia un archivo que no está');
select throws_ok($$ select public.alumno_fijar_foto('88400001', '../otro.jpg') $$, 'Archivo inválido', 'no acepta nombres raros');
select lives_ok(
  $$ insert into storage.objects (bucket_id, name) values ('alumnos', 'aaaaaaaa-0000-4000-8000-000000000001.jpg') $$,
  'el entrenador sin permiso de altas sube una foto');
select is(public.alumno_fijar_foto('88400001', 'aaaaaaaa-0000-4000-8000-000000000001.jpg'), null, 'y la pone (no había otra)');
select throws_ok(
  $$ select public.alumno_fijar_foto('88400002', 'aaaaaaaa-0000-4000-8000-000000000001.jpg') $$,
  'Esa foto ya está usada', 'una foto no se comparte entre alumnos');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name) values ('comprobantes', 'bbbbbbbb-0000-4000-8000-000000000009.jpg') $$,
  '42501', null, 'sin permiso de altas no sube comprobantes');
reset role;

-- 3) La puerta: solo ve la foto de quien acaba de marcar en ella.
select set_config('request.jwt.claims', '{"sub":"d1000000-0000-4000-8000-000000000004","role":"authenticated"}', true);
set local role authenticated;
select is((select count(*)::int from storage.objects where bucket_id = 'alumnos'), 0, 'antes de marcar, la puerta no ve fotos');
select is(
  public.puerta_ingreso('88400001') ->> 'foto', 'aaaaaaaa-0000-4000-8000-000000000001.jpg', 'el ingreso devuelve la foto');
select is((select count(*)::int from storage.objects where bucket_id = 'alumnos'), 1, 'después de marcar, la ve');
select throws_ok(
  $$ select public.alumno_fijar_foto('88400001', null) $$, 'No tenés permiso para cambiar fotos', 'la puerta no cambia fotos');
reset role;
update public.ingresos set fecha = now() - interval '3 minutes' where dni = '88400001';
set local role authenticated;
select is((select count(*)::int from storage.objects where bucket_id = 'alumnos'), 0, 'pasados 2 minutos ya no la ve');
reset role;

-- 4) Comprobante de un cobro: quien cobra lo agrega al suyo recién hecho.
select set_config('request.jwt.claims', '{"sub":"d1000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
set local role authenticated;
select public.registrar_cobro('88400001', 'mensual', 'transferencia', (select precio from public.listar_planes() where id = 'mensual'));
insert into storage.objects (bucket_id, name) values ('comprobantes', 'bbbbbbbb-0000-4000-8000-000000000001.jpg');
select is(
  public.cobro_fijar_comprobante('bbbbbbbb-0000-4000-8000-000000000001.jpg', p_dni => '88400001'), null,
  'se adjunta al último cobro propio del alumno');
select is((select count(*)::int from storage.objects where bucket_id = 'comprobantes'), 0, 'una vez adjunto, el entrenador no lo ve');
select throws_ok(
  $$ select public.cobro_fijar_comprobante(null, p_dni => '88400001') $$,
  'Solo el administrador puede cambiar ese comprobante', 'el entrenador no lo quita');
select throws_ok(
  $$ select public.cobro_fijar_comprobante('bbbbbbbb-0000-4000-8000-000000000001.jpg', p_dni => '88400002') $$,
  'No se encontró el cobro', 'sin cobro reciente no hay dónde adjuntar');
reset role;
select ok(public.archivo_en_uso('comprobantes', 'bbbbbbbb-0000-4000-8000-000000000001.jpg'), 'queda en uso: nadie lo puede borrar');

select set_config('request.jwt.claims', '{"sub":"d1000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
set local role authenticated;
select throws_ok(
  $$ select public.cobro_fijar_comprobante(null, p_dni => '88400001') $$,
  'No tenés permiso para cargar comprobantes', 'sin permiso de altas no toca comprobantes');
reset role;

-- 5) El administrador ve, reemplaza y carga facturas de gastos (también de una caja cerrada).
select set_config('request.jwt.claims', '{"sub":"d1000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
set local role authenticated;
select is((select count(*)::int from storage.objects where bucket_id = 'comprobantes'), 1, 'el administrador ve el comprobante');
insert into storage.objects (bucket_id, name) values ('comprobantes', 'bbbbbbbb-0000-4000-8000-000000000002.jpg');
select is(
  public.cobro_fijar_comprobante(
    'bbbbbbbb-0000-4000-8000-000000000002.jpg', p_cobro => (select id from public.cobros where dni = '88400001')),
  'bbbbbbbb-0000-4000-8000-000000000001.jpg', 'al reemplazar devuelve el anterior');
reset role;
select ok(not public.archivo_en_uso('comprobantes', 'bbbbbbbb-0000-4000-8000-000000000001.jpg'), 'el anterior queda libre para borrar');
create table public._t_gasto (id uuid);
grant select, insert on public._t_gasto to authenticated;
-- Los datos de prueba pueden traer la caja de hoy cerrada (se borra solo dentro de esta transacción).
reset role;
delete from public.cajas where dia = public.hoy_gimnasio();
set local role authenticated;
insert into public._t_gasto select public.registrar_gasto(1000, 'Luz', null, 'efectivo');
reset role;
insert into public.cajas (dia, cerrada_en, contado) values (public.hoy_gimnasio(), now(), 0)
on conflict (dia) do update set cerrada_en = now(), contado = 0;
set local role authenticated;
insert into storage.objects (bucket_id, name) values ('comprobantes', 'cccccccc-0000-4000-8000-000000000001.jpg');
select lives_ok(
  $$ select public.gasto_fijar_comprobante((select id from public._t_gasto), 'cccccccc-0000-4000-8000-000000000001.jpg') $$,
  'se carga la factura de un gasto aunque la caja del día esté cerrada');
select is(
  (select comprobante from public.gastos where id = (select id from public._t_gasto)),
  'cccccccc-0000-4000-8000-000000000001.jpg', 'queda en el gasto');
reset role;
select set_config('request.jwt.claims', '{"sub":"d1000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
set local role authenticated;
select throws_ok(
  $$ select public.gasto_fijar_comprobante((select id from public._t_gasto), null) $$,
  'Solo el administrador puede cargar comprobantes de gastos', 'el entrenador no toca facturas');

-- 6) Borrar el alumno devuelve sus archivos y deja el cobro sin comprobante.
create temporary table _t_borrado on commit drop as select public.alumno_borrar('88400001') as r;
reset role;
select is((select r -> 'fotos' ->> 0 from _t_borrado), 'aaaaaaaa-0000-4000-8000-000000000001.jpg', 'devuelve la foto');
select is((select r -> 'comprobantes' ->> 0 from _t_borrado), 'bbbbbbbb-0000-4000-8000-000000000002.jpg', 'devuelve el comprobante');
select ok(
  not public.archivo_en_uso('alumnos', 'aaaaaaaa-0000-4000-8000-000000000001.jpg')
  and not public.archivo_en_uso('comprobantes', 'bbbbbbbb-0000-4000-8000-000000000002.jpg'),
  'quedan libres para borrar');
select is((select count(*)::int from public.cobros where comprobante like 'bbbbbbbb%'), 0, 'ningún cobro conserva el comprobante');
select ok(public.archivo_en_uso('comprobantes', 'cccccccc-0000-4000-8000-000000000001.jpg'), 'la factura del gasto no se toca');

select * from finish();
rollback;
