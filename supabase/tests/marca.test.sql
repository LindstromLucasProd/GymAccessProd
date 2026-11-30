-- Tests de la marca del gimnasio. Corren con: supabase test db  (necesita `supabase start`).
-- Todo pasa dentro de una transacción que se deshace al final: no deja nada en la base.
begin;
create extension if not exists pgtap with schema extensions;
select plan(28);

-- Cuentas de prueba: un administrador y un entrenador (rol 'personal').
insert into auth.users (id, email, aud, role) values
  ('33333333-3333-4333-8333-333333333333', 'admin.marca@test.local', 'authenticated', 'authenticated'),
  ('44444444-4444-4444-8444-444444444444', 'entrenador.marca@test.local', 'authenticated', 'authenticated');
insert into public.personal (usuario_id, nombre, rol, email) values
  ('33333333-3333-4333-8333-333333333333', 'Admin de prueba', 'administrador', 'admin.marca@test.local'),
  ('44444444-4444-4444-8444-444444444444', 'Entrenador de prueba', 'personal', 'entrenador.marca@test.local');

-- 1) Permisos: la clave pública lee la marca, solo el administrador la cambia.
select ok(has_function_privilege('anon', 'public.marca_publica()', 'execute'), 'anon puede ejecutar marca_publica()');
select ok(has_function_privilege('authenticated', 'public.marca_publica()', 'execute'), 'authenticated puede ejecutar marca_publica()');
select ok(not has_function_privilege('anon', 'public.fijar_marca(jsonb, timestamptz)', 'execute'), 'anon no puede ejecutar fijar_marca');
select ok(has_function_privilege('authenticated', 'public.fijar_marca(jsonb, timestamptz)', 'execute'), 'authenticated puede ejecutar fijar_marca (la función exige ser administrador)');

-- 2) Por defecto: GymAccess, sin color ni logos, y la clave pública no recibe los mensajes.
set local role anon;
select is((public.marca_publica()->>'nombre'), 'GymAccess', 'por defecto el nombre es GymAccess');
select is((public.marca_publica()->>'nombre_corto'), 'GymAccess', 'el nombre corto sale de las primeras 12 letras del nombre');
select ok(public.marca_publica()->>'acento' is null, 'por defecto no hay color');
select ok(public.marca_publica()->>'mensajes' is null, 'anon no recibe los mensajes de WhatsApp');
reset role;

-- 3) El entrenador no cambia la marca.
select set_config('request.jwt.claims', '{"sub":"44444444-4444-4444-8444-444444444444","role":"authenticated"}', true);
set local role authenticated;
select throws_ok(
  $$ select public.fijar_marca('{"nombre":"Otro"}'::jsonb, now()) $$,
  'Solo el administrador puede cambiar la marca',
  'el entrenador no puede cambiar la marca'
);
select ok(public.marca_publica()->>'mensajes' is not null, 'el personal recibe el bloque de mensajes');
reset role;

-- 4) La clave pública no cambia la marca ni escribe la tabla directo.
select set_config('request.jwt.claims', '', true);
set local role anon;
select throws_ok(
  $$ select public.fijar_marca('{"nombre":"Otro"}'::jsonb, now()) $$,
  'permission denied for function fijar_marca',
  'anon no puede cambiar la marca'
);
reset role;

-- 5) El administrador cambia la marca con la versión que leyó.
select set_config('request.jwt.claims', '{"sub":"33333333-3333-4333-8333-333333333333","role":"authenticated"}', true);
set local role authenticated;
create temp table _v on commit drop as select (public.marca_publica()->>'version') as v;
select is(
  (public.fijar_marca(
    '{"nombre":"  Gimnasio Norte  ","nombre_corto":"Norte","acento":"#00AAFF","logo_claro":"logo-claro-1.png","whatsapp":"+54 9 11 5555-1234","direccion":"Calle 1","msg_vencida":"Hola {nombre}, tu {plan} venció el {vence} en {gimnasio}"}'::jsonb,
    (select v::timestamptz from _v)))->>'nombre',
  'Gimnasio Norte',
  'el administrador cambia la marca y el nombre se recorta'
);
select is(public.marca_publica()->>'acento', '#00aaff', 'el color se guarda en minúsculas');
select is(public.marca_publica()->>'whatsapp', '5491155551234', 'el WhatsApp se guarda solo con números');
select is(public.marca_publica()->'mensajes'->>'por_vencer', null, 'un mensaje vacío queda en null (texto por defecto)');

-- 6) Control optimista: la versión vieja se rechaza.
select throws_ok(
  format($$ select public.fijar_marca('{"nombre":"Otro"}'::jsonb, %L::timestamptz) $$, (select v from _v)),
  'La marca cambió en otra pantalla: recargá para ver los cambios antes de guardar',
  'una versión vieja se rechaza'
);
select throws_ok(
  $$ select public.fijar_marca('{"nombre":"Otro"}'::jsonb, null) $$,
  'La marca cambió en otra pantalla: recargá para ver los cambios antes de guardar',
  'sin versión se rechaza'
);

-- 7) Validaciones (con la versión vigente).
create temp table _v2 on commit drop as select (public.marca_publica()->>'version') as v;
select throws_ok(
  $$ select public.fijar_marca('{"nombre":"   "}'::jsonb, (select v::timestamptz from _v2)) $$,
  'Poné el nombre del gimnasio', 'un nombre vacío se rechaza'
);
select throws_ok(
  $$ select public.fijar_marca('{"nombre":"X","acento":"rojo"}'::jsonb, (select v::timestamptz from _v2)) $$,
  'El color tiene que ser #RRGGBB', 'un color que no es #RRGGBB se rechaza'
);
select throws_like(
  $$ select public.fijar_marca('{"nombre":"X","logo_claro":"https://malo.com/x.png"}'::jsonb, (select v::timestamptz from _v2)) $$,
  'Revisá los datos%', 'un logo que no es un nombre de objeto (URL externa) se rechaza'
);
select throws_like(
  $$ select public.fijar_marca('{"nombre":"X","logo_claro":"logo.svg"}'::jsonb, (select v::timestamptz from _v2)) $$,
  'Revisá los datos%', 'un logo SVG se rechaza'
);
select throws_like(
  $$ select public.fijar_marca('{"nombre":"X","msg_vencida":"Hola {otra}"}'::jsonb, (select v::timestamptz from _v2)) $$,
  'Revisá los datos%', 'un mensaje con una variable desconocida se rechaza'
);
select throws_like(
  $$ select public.fijar_marca('{"nombre":"X","whatsapp":"1234"}'::jsonb, (select v::timestamptz from _v2)) $$,
  'Revisá los datos%', 'un WhatsApp de menos de 8 números se rechaza'
);
select throws_ok(
  $$ select public.fijar_marca('{"nombre":"X","campo_raro":"1"}'::jsonb, (select v::timestamptz from _v2)) $$,
  'Campo de marca desconocido', 'un campo desconocido se rechaza'
);

-- 8) Restaurar: nombre GymAccess y el resto vacío.
select is(
  (public.fijar_marca('{"nombre":"GymAccess"}'::jsonb, (select v::timestamptz from _v2)))->>'acento',
  null, 'restaurar deja el color en null'
);
reset role;

-- 9) El bucket de logos solo acepta PNG y WebP.
select is(
  (select allowed_mime_types from storage.buckets where id = 'marca'),
  array['image/png', 'image/webp'], 'el bucket marca solo acepta PNG y WebP'
);

-- 10) El bucket tiene tope de 512 KB y un entrenador no puede subir archivos.
select is(
  (select file_size_limit from storage.buckets where id = 'marca'),
  524288::bigint, 'el bucket marca tiene tope de 524288 bytes'
);
select set_config('request.jwt.claims', '{"sub":"44444444-4444-4444-8444-444444444444","role":"authenticated"}', true);
set local role authenticated;
select throws_ok(
  $$ insert into storage.objects (bucket_id, name) values ('marca', 'logo-claro-1.png') $$,
  '42501', null, 'un entrenador no puede subir al bucket marca'
);
reset role;

select * from finish();
rollback;
