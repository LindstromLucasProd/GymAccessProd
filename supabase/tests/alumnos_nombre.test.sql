-- Tests del apellido y el nombre de los alumnos. Corren con: supabase test db  (necesita `supabase start`).
-- Todo pasa dentro de una transacción que se deshace al final: no deja nada en la base.
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

-- Cuenta de prueba: administrador (puede dar altas).
insert into auth.users (id, email, aud, role) values ('b1111111-1111-4111-8111-111111111111', 'admin.nombre@test.local', 'authenticated', 'authenticated');
insert into public.personal (usuario_id, nombre, rol, email) values ('b1111111-1111-4111-8111-111111111111', 'Admin Nombre', 'administrador', 'admin.nombre@test.local');
update public.planes set precio = 50000, activo = true where id = 'mensual';

-- 1) capitalizar_nombre: inicial en mayúscula, resto en minúscula, sin espacios de más.
select is(public.capitalizar_nombre('maría  del CARMEN'), 'María Del Carmen', 'capitaliza cada palabra');
select is(public.capitalizar_nombre('  LUCAS  '), 'Lucas', 'quita espacios y baja las mayúsculas');
select is(public.capitalizar_nombre(null), '', 'null queda vacío');
select is(public.capitalizar_nombre('ÑANDÚ'), 'Ñandú', 'maneja ñ y tildes');

-- 2) El disparador normaliza al insertar con apellido y nombre por separado.
insert into public.alumnos (dni, nombre, apellido, plan, vence) values ('88100001', 'nicolás', 'TRAVERSARO', 'mensual', public.hoy_gimnasio() + 10);
select is((select nombre from public.alumnos where dni = '88100001'), 'Nicolás', 'el nombre se guarda capitalizado');
select is((select apellido from public.alumnos where dni = '88100001'), 'Traversaro', 'el apellido se guarda capitalizado');
select is((select nombre_completo from public.alumnos where dni = '88100001'), 'Traversaro, Nicolás', 'nombre_completo es «Apellido, Nombre»');

-- 3) Un texto «Nombre Apellido» sin apellido propio (seeds, pantallas viejas): la última palabra es el apellido.
insert into public.alumnos (dni, nombre, plan, vence) values ('88100002', 'maria candelaria TABERNERO', 'mensual', public.hoy_gimnasio() + 10);
select is((select nombre_completo from public.alumnos where dni = '88100002'), 'Tabernero, Maria Candelaria', 'separa la última palabra como apellido');

-- 4) Una sola palabra queda como nombre, sin apellido.
insert into public.alumnos (dni, nombre, plan, vence) values ('88100003', 'maximiliano', 'mensual', public.hoy_gimnasio() + 10);
select is((select nombre_completo from public.alumnos where dni = '88100003'), 'Maximiliano', 'sin apellido, nombre_completo es solo el nombre');

-- 5) Al editar también se normaliza y nombre_completo sigue al cambio.
update public.alumnos set apellido = 'pérez', nombre = 'JUAN' where dni = '88100003';
select is((select nombre_completo from public.alumnos where dni = '88100003'), 'Pérez, Juan', 'la edición se normaliza y actualiza nombre_completo');

-- 6) alta_alumno exige el apellido, y lo guarda capitalizado.
select set_config('request.jwt.claims', '{"sub":"b1111111-1111-4111-8111-111111111111","role":"authenticated"}', true);
set local role authenticated;
select throws_ok(
  $$ select public.alta_alumno('88100004', 'Lucia', '', 'mensual', 'efectivo') $$,
  'P0001', 'Falta el apellido', 'el alta sin apellido se rechaza'
);
select lives_ok(
  $$ select public.alta_alumno('88100005', 'lucía', '', 'mensual', 'efectivo', null, null, null, 'BIANCHI') $$,
  'el alta con apellido y nombre separados funciona'
);
select is((select nombre_completo from public.alumnos where dni = '88100005'), 'Bianchi, Lucía', 'el alta guarda «Apellido, Nombre» capitalizado');
select is((select count(*)::int from public.alumnos where dni = '88100006'), 0, 'un alta rechazada no deja el alumno a medias');

select * from finish();
rollback;
