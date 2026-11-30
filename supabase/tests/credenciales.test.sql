-- Tests de las credenciales del alumno (códigos de activación, PIN que crea el alumno y freno contra fuerza bruta). Corren con: supabase test db  (necesita `supabase start`).
-- Todo pasa dentro de una transacción que se deshace al final: no deja nada en la base.
-- Dentro de una transacción now() no avanza: los bloqueos se comparan contra now() exacto.
begin;
create extension if not exists pgtap with schema extensions;
select plan(96);

-- Cuentas: administrador, entrenador sin permiso de altas, entrenador con permiso y un usuario que no es del personal.
insert into auth.users (id, email, aud, role) values
  ('a1000000-0000-4000-8000-000000000001', 'admin.cred@test.local', 'authenticated', 'authenticated'),
  ('a1000000-0000-4000-8000-000000000002', 'sinalta.cred@test.local', 'authenticated', 'authenticated'),
  ('a1000000-0000-4000-8000-000000000003', 'conalta.cred@test.local', 'authenticated', 'authenticated'),
  ('a1000000-0000-4000-8000-000000000004', 'nadie.cred@test.local', 'authenticated', 'authenticated');
insert into public.personal (usuario_id, nombre, rol, email, puede_alta) values
  ('a1000000-0000-4000-8000-000000000001', 'Admin', 'administrador', 'admin.cred@test.local', false),
  ('a1000000-0000-4000-8000-000000000002', 'Sin alta', 'personal', 'sinalta.cred@test.local', false),
  ('a1000000-0000-4000-8000-000000000003', 'Con alta', 'personal', 'conalta.cred@test.local', true);

insert into public.alumnos (dni, nombre, plan, vence)
select d, 'Alumno ' || d, 'mensual', public.hoy_gimnasio() + 10
  from unnest(array['88200001','88200002','88200003','88200004','88200005','88200006','88200007','88200008','88200009','88200011','88200012']) d;
delete from public.acceso_fallos;

-- Tabla auxiliar para guardar lo que devuelven las funciones (el código sale una sola vez y hay que poder verificarlo).
create table public._t_cod (alumno_dni text, codigo text, estado text);
grant all on public._t_cod to authenticated, anon;

-- 1) Relleno de ultimo_ingreso: corre UNA sola vez. Se simula quitando la columna y corriendo el mismo bloque de schema.sql.
insert into public.alumno_acceso (dni, pin_hash, actualizado) values
  ('88200011', extensions.crypt('111111', extensions.gen_salt('bf', 4)), now() - interval '40 days'),
  ('88200012', extensions.crypt('222222', extensions.gen_salt('bf', 4)), now() - interval '30 days');
insert into public.alumno_sesiones (token_hash, dni, creada, expira) values ('tok-relleno', '88200011', now() - interval '5 days', now() + interval '85 days');
alter table public.alumno_acceso drop column ultimo_ingreso;
do $$
begin
  if not exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'alumno_acceso' and column_name = 'ultimo_ingreso') then
    alter table public.alumno_acceso add column ultimo_ingreso timestamptz;
    update public.alumno_acceso x
       set ultimo_ingreso = coalesce((select max(s.creada) from public.alumno_sesiones s where s.dni = x.dni), x.actualizado);
  end if;
end $$;
select is(
  (select count(*)::int from public.alumno_acceso where dni in ('88200011', '88200012') and ultimo_ingreso is not null),
  2,
  'el relleno marca como usadas las filas que ya existían, incluso la que no tiene sesión'
);
insert into public.alumno_acceso (dni, pin_hash) values ('88200009', extensions.crypt('333333', extensions.gen_salt('bf', 4)));
do $$
begin
  if not exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'alumno_acceso' and column_name = 'ultimo_ingreso') then
    alter table public.alumno_acceso add column ultimo_ingreso timestamptz;
    update public.alumno_acceso x set ultimo_ingreso = now();
  end if;
end $$;
select ok(
  (select ultimo_ingreso is null from public.alumno_acceso where dni = '88200009'),
  'volver a correr el bloque no toca un PIN nuevo sin usar'
);
delete from public.alumno_acceso where dni in ('88200009', '88200011', '88200012');
delete from public.alumno_sesiones where token_hash = 'tok-relleno';

-- 2) Permisos de ejecución (después de un `db reset`, que es donde corre schema.sql completo).
select ok(has_function_privilege('authenticated', 'public.alumno_generar_codigos(text[], text)', 'execute'), 'authenticated ejecuta alumno_generar_codigos');
select ok(not has_function_privilege('anon', 'public.alumno_generar_codigos(text[], text)', 'execute'), 'anon no ejecuta alumno_generar_codigos');
select ok(not has_function_privilege('anon', 'public.alumno_generar_codigo(text)', 'execute'), 'anon no ejecuta alumno_generar_codigo');
select ok(has_function_privilege('authenticated', 'public.alumnos_acceso()', 'execute'), 'authenticated ejecuta alumnos_acceso');
select ok(not has_function_privilege('anon', 'public.alumnos_acceso()', 'execute'), 'anon no ejecuta alumnos_acceso');
select ok(has_function_privilege('authenticated', 'public.alumno_desbloquear(text)', 'execute'), 'authenticated ejecuta alumno_desbloquear');
select ok(not has_function_privilege('anon', 'public.alumno_desbloquear(text)', 'execute'), 'anon no ejecuta alumno_desbloquear');
select ok(not has_function_privilege('authenticated', 'public.codigo_al_azar()', 'execute'), 'authenticated no ejecuta codigo_al_azar (interna)');
select ok(not has_function_privilege('anon', 'public.codigo_al_azar()', 'execute'), 'anon no ejecuta codigo_al_azar (interna)');
select ok(not has_function_privilege('anon', 'public.pin_debil(text, text)', 'execute'), 'anon no ejecuta pin_debil (interna)');
select ok(has_function_privilege('anon', 'public.alumno_ingresar(text, text)', 'execute'), 'anon ejecuta alumno_ingresar');
select ok(has_function_privilege('anon', 'public.alumno_activar(text, text, text)', 'execute'), 'anon ejecuta alumno_activar');
select hasnt_function('public', 'alumno_generar_pin', array['text'], 'el personal ya no genera PINs: alumno_generar_pin no existe');
select hasnt_function('public', 'alumno_generar_pines', array['text[]', 'text'], 'alumno_generar_pines no existe');

-- 3) Quién puede generar.
set local role anon;
select throws_ok($$ select * from public.alumno_generar_codigos(array['88200001']) $$, '42501', null, 'anon no puede generar códigos');
reset role;

select set_config('request.jwt.claims', '{"sub":"a1000000-0000-4000-8000-000000000004","role":"authenticated"}', true);
set local role authenticated;
select throws_ok($$ select * from public.alumno_generar_codigos(array['88200001']) $$, 'No tenés permiso para generar códigos de activación', 'un usuario que no es del personal no genera códigos');
select is((select count(*)::int from public.alumnos_acceso()), 0, 'un usuario que no es del personal no ve el estado de acceso');
reset role;

select set_config('request.jwt.claims', '{"sub":"a1000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
set local role authenticated;
select throws_ok($$ select * from public.alumno_generar_codigos(array['88200001']) $$, 'No tenés permiso para generar códigos de activación', 'el entrenador sin permiso de altas no genera códigos');
select throws_ok($$ select public.alumno_generar_codigo('88200001') $$, 'No tenés permiso para generar códigos de activación', 'el entrenador sin permiso de altas no genera el código de uno');
select throws_ok($$ select public.alumno_desbloquear('88200001') $$, 'No tenés permiso para desbloquear alumnos', 'el entrenador sin permiso de altas no desbloquea');
reset role;

-- 4) Entrenador con permiso de altas: modo «nuevos».
select set_config('request.jwt.claims', '{"sub":"a1000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
set local role authenticated;
insert into public._t_cod select * from public.alumno_generar_codigos(array['88200001', '88200002', '88200002', '99999999']);
select is((select count(*)::int from public._t_cod), 3, 'los DNI repetidos se cuentan una sola vez');
select is(
  (select array_agg(estado order by alumno_dni) from public._t_cod),
  array['nuevo', 'nuevo', 'no_existe'],
  'dos nuevos y un DNI que no existe (que no corta al resto)'
);
reset role;
select ok(
  (select bool_and(t.codigo ~ '^\d{8}$' and extensions.crypt(t.codigo, c.codigo_hash) = c.codigo_hash)
     from public._t_cod t join public.alumno_activacion c on c.dni = t.alumno_dni where t.estado = 'nuevo'),
  'cada código nuevo tiene 8 números y coincide con su bcrypt'
);
select ok(
  (select bool_and(expira = now() + interval '7 days') from public.alumno_activacion where dni in ('88200001', '88200002')),
  'cada código vence a los 7 días'
);
select is((select count(*)::int from public.alumno_acceso where dni in ('88200001', '88200002')), 0, 'generar códigos no crea ningún PIN');
select is(
  (select count(*)::int from public.auditoria where operacion = 'NUEVO_CODIGO' and clave in ('88200001', '88200002')),
  2,
  'cada código generado queda en la auditoría'
);
select is(
  (select array_agg(distinct k order by k) from public.auditoria a, jsonb_object_keys(a.despues) k
    where a.operacion = 'NUEVO_CODIGO' and a.clave in ('88200001', '88200002')),
  array['masivo', 'reemplazo'],
  'la auditoría guarda solo {masivo, reemplazo}: nunca el código'
);
select ok(
  (select bool_and(antes is null) from public.auditoria where operacion = 'NUEVO_CODIGO' and clave in ('88200001', '88200002')),
  'la auditoría no guarda el estado anterior'
);

create table public._t_hash as select dni, codigo_hash from public.alumno_activacion where dni = '88200001';
select set_config('request.jwt.claims', '{"sub":"a1000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
set local role authenticated;
select is(
  (select estado || coalesce(codigo, '-') from public.alumno_generar_codigos(array['88200001'])),
  'ya_tenia-',
  'en modo nuevos, quien ya tiene un código vigente no recibe otro'
);
reset role;
select is(
  (select codigo_hash from public.alumno_activacion where dni = '88200001'),
  (select codigo_hash from public._t_hash),
  'el código que ya existía no se tocó'
);

-- 5) Modo «sin_uso»: reemplaza el código sin usar, respeta al que ya activó y genera para el que no tenía.
insert into public.alumno_acceso (dni, pin_hash, ultimo_ingreso) values
  ('88200003', extensions.crypt('482913', extensions.gen_salt('bf', 4)), now()),
  ('88200006', extensions.crypt('482913', extensions.gen_salt('bf', 4)), now());
insert into public.alumno_sesiones (token_hash, dni, expira) values ('tok-usado', '88200003', now() + interval '80 days');
delete from public._t_cod;
select set_config('request.jwt.claims', '{"sub":"a1000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
set local role authenticated;
insert into public._t_cod select * from public.alumno_generar_codigos(array['88200001', '88200003', '88200004'], 'sin_uso');
select is(
  (select array_agg(estado order by alumno_dni) from public._t_cod),
  array['reemplazado', 'ya_tenia', 'nuevo'],
  'sin_uso reemplaza el código sin usar, respeta al que ya activó y genera para el que no tenía'
);
select throws_ok(
  $$ select * from public.alumno_generar_codigos(array['88200003'], 'todos') $$,
  'Solo el administrador puede darle un código a quien ya activó',
  'el modo todos es solo del administrador'
);
reset role;
select isnt(
  (select codigo_hash from public.alumno_activacion where dni = '88200001'),
  (select codigo_hash from public._t_hash),
  'el código reemplazado cambió (el anterior deja de servir)'
);
select is((select count(*)::int from public.alumno_sesiones where dni = '88200003'), 1, 'sin_uso no cerró la sesión de quien ya activó');

-- 6) Administrador: modo «todos», límites y modo inválido.
select set_config('request.jwt.claims', '{"sub":"a1000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
set local role authenticated;
delete from public._t_cod;
insert into public._t_cod select * from public.alumno_generar_codigos(array['88200003'], 'todos');
select is((select estado from public._t_cod), 'reemplazado', 'el administrador le da un código a quien ya activó');
select throws_ok(
  $$ select * from public.alumno_generar_codigos((select array_agg(g::text) from generate_series(1, 101) g)) $$,
  'Como máximo 100 alumnos por vez',
  '101 DNI en una llamada dan error'
);
select throws_ok($$ select * from public.alumno_generar_codigos(array['88200001'], 'cualquiera') $$, 'Modo inválido', 'un modo desconocido da error');
reset role;
select is((select count(*)::int from public.alumno_sesiones where dni = '88200003'), 1, 'generar el código no cierra sesiones: se cierran recién al usarlo');
select ok((select ultimo_ingreso is not null from public.alumno_acceso where dni = '88200003'), 'hasta usar el código, la cuenta sigue activa con su PIN');
select is(
  (select (despues->>'reemplazo')::boolean from public.auditoria where operacion = 'NUEVO_CODIGO' and clave = '88200003' order by id desc limit 1),
  true,
  'la auditoría marca reemplazo = true'
);

-- 7) Uno solo (la ficha): admin, con permiso de altas y sin permiso.
select set_config('request.jwt.claims', '{"sub":"a1000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
set local role authenticated;
select ok((select public.alumno_generar_codigo('88200005') ~ '^\d{8}$'), 'el administrador genera un código de 8 números');
reset role;
select is(
  (select (despues->>'reemplazo')::boolean from public.auditoria where operacion = 'NUEVO_CODIGO' and clave = '88200005' order by id desc limit 1),
  false,
  'reemplazo = false con un alumno sin código ni cuenta'
);
select is(
  (select array_agg(distinct k order by k) from public.auditoria a, jsonb_object_keys(a.despues) k
    where a.operacion = 'NUEVO_CODIGO' and a.clave = '88200005'),
  array['masivo', 'reemplazo'],
  'la auditoría del código individual guarda solo {masivo, reemplazo}: nunca el código'
);
select set_config('request.jwt.claims', '{"sub":"a1000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
set local role authenticated;
select ok((select public.alumno_generar_codigo('88200005') ~ '^\d{8}$'), 'quien puede dar altas regenera un código sin usar');
select throws_ok(
  $$ select public.alumno_generar_codigo('88200006') $$,
  'Este alumno ya activó su cuenta: solo el administrador puede darle un código nuevo',
  'quien puede dar altas no le da un código a quien ya activó'
);
reset role;
select is(
  (select (despues->>'reemplazo')::boolean from public.auditoria where operacion = 'NUEVO_CODIGO' and clave = '88200005' order by id desc limit 1),
  true,
  'reemplazo = true con un alumno que ya tenía código'
);
select set_config('request.jwt.claims', '{"sub":"a1000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
set local role authenticated;
select ok((select public.alumno_generar_codigo('88200006') ~ '^\d{8}$'), 'el administrador sí (se olvidó el PIN)');
reset role;

-- 8) codigo_al_azar y pin_debil.
select is((select count(*)::int from generate_series(1, 200) where public.codigo_al_azar() ~ '^\d{8}$'), 200, '200 códigos al azar tienen 8 números');
select ok(
  public.pin_debil('123456', '30111222') and public.pin_debil('000000', '30111222') and public.pin_debil('654321', '30111222')
    and public.pin_debil('890123', '30111222') and public.pin_debil('111222', '40111222'),
  'pin_debil rechaza escaleras, repetidos y el final del DNI'
);
select ok(not public.pin_debil('482913', '30111222') and not public.pin_debil('112233', '30111222'), 'pin_debil acepta un PIN cualquiera');

-- 9) alumno_ingresar: ingreso correcto, freno global y bloqueo progresivo por DNI.
insert into public.alumno_acceso (dni, pin_hash) values
  ('88200007', extensions.crypt('123456', extensions.gen_salt('bf', 4))),
  ('88200008', extensions.crypt('654321', extensions.gen_salt('bf', 4)));
delete from public.acceso_fallos;

select is(public.alumno_ingresar('88299999', '000000')->>'motivo', 'credenciales', 'un DNI que no existe responde credenciales');
select is((select coalesce(sum(n), 0)::int from public.acceso_fallos), 1, 'un DNI que no existe suma al freno global');
delete from public.acceso_fallos;

select is((public.alumno_ingresar('88200007', '123456')->>'ok')::boolean, true, 'con el PIN correcto se entra');
select ok(
  (select ultimo_ingreso is not null and intentos = 0 and fallos_dia = 0 and fallos_desde is null from public.alumno_acceso where dni = '88200007'),
  'un ingreso correcto fija ultimo_ingreso y deja los contadores en cero'
);

insert into public.acceso_fallos (minuto, n) values (date_trunc('minute', now()), 59);
select is((public.alumno_ingresar('88200007', '123456')->>'ok')::boolean, true, 'con 59 fallos en 10 minutos todavía se entra');
update public.acceso_fallos set n = 60;
select is(
  (public.alumno_ingresar('88200007', '123456')->>'ok')::boolean, true,
  'con el freno activo, un DNI sin fallos recientes que acierta el PIN a la primera entra'
);
select is(public.alumno_ingresar('88200008', '000000')->>'motivo', 'ocupado', 'con el freno activo, el fallo de un DNI sin fallos previos responde ocupado');
select is((select fallos_dia from public.alumno_acceso where dni = '88200008'), 1, 'ese fallo queda en el DNI: ya gastó su único intento');
select is(
  public.alumno_ingresar('88200008', '654321')->>'motivo', 'ocupado',
  'con el freno activo, un DNI con fallos recientes responde ocupado incluso con el PIN correcto'
);
select is(public.alumno_ingresar('88299999', '000000')->>'motivo', 'ocupado', 'con el freno activo, un DNI que no existe responde ocupado');
select is((select sum(n)::int from public.acceso_fallos), 63, 'con el freno activo todo fallo sigue sumando al freno');
delete from public.acceso_fallos;
update public.alumno_acceso set intentos = 0, fallos_dia = 0, fallos_desde = null, bloqueado_hasta = null where dni = '88200008';

select is(public.alumno_ingresar('88200008', '000000')->>'motivo', 'credenciales', 'fallo 1');
select is(public.alumno_ingresar('88200008', '000000')->>'motivo', 'credenciales', 'fallo 2');
select is(public.alumno_ingresar('88200008', '000000')->>'motivo', 'credenciales', 'fallo 3');
select is(public.alumno_ingresar('88200008', '000000')->>'motivo', 'credenciales', 'fallo 4');
select is(public.alumno_ingresar('88200008', '000000')->>'motivo', 'credenciales', 'fallo 5');
select is(
  (select bloqueado_hasta from public.alumno_acceso where dni = '88200008'),
  now() + interval '15 minutes',
  'el quinto fallo bloquea 15 minutos'
);
select is(public.alumno_ingresar('88200008', '654321')->>'motivo', 'bloqueado', 'bloqueado, ni el PIN correcto entra');
select is(
  (select fallos_dia from public.alumno_acceso where dni = '88200008'),
  5,
  'un DNI bloqueado no suma fallos'
);
select is((public.alumno_ingresar('88200007', '123456')->>'ok')::boolean, true, 'el bloqueo de un DNI no afecta a otro');

update public.alumno_acceso set bloqueado_hasta = null, intentos = 0, fallos_dia = 9, fallos_desde = now() where dni = '88200008';
do $$ begin perform public.alumno_ingresar('88200008', '000000'); end $$;
select is(
  (select bloqueado_hasta from public.alumno_acceso where dni = '88200008'),
  now() + interval '1 hour',
  'el fallo 10 de la ventana bloquea 1 hora'
);
update public.alumno_acceso set bloqueado_hasta = null, intentos = 0, fallos_dia = 14, fallos_desde = now() where dni = '88200008';
do $$ begin perform public.alumno_ingresar('88200008', '000000'); end $$;
select is(
  (select bloqueado_hasta from public.alumno_acceso where dni = '88200008'),
  now() + interval '24 hours',
  'el fallo 15 de la ventana bloquea 24 horas'
);
update public.alumno_acceso set bloqueado_hasta = null, intentos = 0, fallos_dia = 14, fallos_desde = now() - interval '25 hours' where dni = '88200008';
do $$ begin perform public.alumno_ingresar('88200008', '000000'); end $$;
select is(
  (select fallos_dia from public.alumno_acceso where dni = '88200008'),
  1,
  'con la ventana vencida (más de 24 h) el siguiente fallo vuelve a contar desde 1'
);
update public.alumno_acceso set fallos_dia = 3, fallos_desde = now(), intentos = 2 where dni = '88200008';
select is((public.alumno_ingresar('88200008', '654321')->>'ok')::boolean, true, 'con el PIN correcto entra');
select ok(
  (select intentos = 0 and fallos_dia = 0 and fallos_desde is null and bloqueado_hasta is null from public.alumno_acceso where dni = '88200008'),
  'un ingreso correcto reinicia intentos, fallos del día y bloqueo'
);

-- 10) alumno_desbloquear.
update public.alumno_acceso set bloqueado_hasta = now() + interval '24 hours', fallos_dia = 15, fallos_desde = now() where dni = '88200008';
select set_config('request.jwt.claims', '{"sub":"a1000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
set local role authenticated;
select is(
  (select bloqueado from public.alumnos_acceso() where alumno_dni = '88200008'),
  true,
  'el personal ve quién está bloqueado'
);
select throws_ok($$ select public.alumno_desbloquear('88200008') $$, 'No tenés permiso para desbloquear alumnos', 'sin permiso de altas no se desbloquea');
reset role;
select set_config('request.jwt.claims', '{"sub":"a1000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
set local role authenticated;
select lives_ok($$ select public.alumno_desbloquear('88200008') $$, 'quien puede dar altas desbloquea');
reset role;
select ok(
  (select bloqueado_hasta is null and fallos_dia = 0 and intentos = 0 from public.alumno_acceso where dni = '88200008'),
  'desbloquear deja al alumno sin bloqueo ni fallos'
);
select ok(
  (select pin_hash = extensions.crypt('654321', pin_hash) from public.alumno_acceso where dni = '88200008'),
  'desbloquear no cambia el PIN'
);
select is(
  (select count(*)::int from public.auditoria where tabla = 'alumno_acceso' and operacion = 'DESBLOQUEO' and clave = '88200008'),
  1,
  'el desbloqueo queda en la auditoría'
);
select set_config('request.jwt.claims', '{"sub":"a1000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
set local role authenticated;
select throws_ok($$ select public.alumno_desbloquear('88200009') $$, 'Ese alumno no tiene PIN', 'no se desbloquea a quien no tiene PIN');
reset role;

-- 11) alumno_activar: con el código de recepción el alumno crea su PIN.
delete from public.acceso_fallos;
delete from public._t_cod;
select set_config('request.jwt.claims', '{"sub":"a1000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
set local role authenticated;
insert into public._t_cod
select d, public.alumno_generar_codigo(d), 'nuevo' from unnest(array['88200009', '88200011', '88200012']) d;
reset role;
set local role anon;
select is(public.alumno_activar('88200009', '00000000', '482913')->>'motivo', 'codigo', 'un código incorrecto responde codigo');
select is(
  public.alumno_activar('88200009', (select codigo from public._t_cod where alumno_dni = '88200009'), '123456')->>'motivo',
  'pin_debil',
  'un PIN fácil de adivinar responde pin_debil'
);
select is(
  (public.alumno_activar('88200009', (select codigo from public._t_cod where alumno_dni = '88200009'), '482913')->>'ok')::boolean,
  true,
  'con el código correcto activa la cuenta y entra'
);
select is(
  public.alumno_activar('88200009', (select codigo from public._t_cod where alumno_dni = '88200009'), '583920')->>'motivo',
  'codigo',
  'el mismo código no sirve dos veces'
);
select is((public.alumno_ingresar('88200009', '482913')->>'ok')::boolean, true, 'después entra con DNI + el PIN que eligió');
reset role;
select ok(
  (select pin_hash = extensions.crypt('482913', pin_hash) and ultimo_ingreso is not null from public.alumno_acceso where dni = '88200009'),
  'el PIN queda como bcrypt y la cuenta activa'
);
select is((select count(*)::int from public.alumno_activacion where dni = '88200009'), 0, 'el código se borra al usarlo');
select is(
  (select count(*)::int from public.auditoria where operacion = 'ACTIVACION' and clave = '88200009'),
  1,
  'la activación queda en la auditoría'
);
set local role anon;
select is(
  (select count(*)::int from generate_series(1, 5) where public.alumno_activar('88200011', '00000000', '482913')->>'motivo' = 'codigo'),
  5,
  'cinco códigos incorrectos'
);
select is(
  public.alumno_activar('88200011', (select codigo from public._t_cod where alumno_dni = '88200011'), '482913')->>'motivo',
  'codigo',
  'al quinto fallo el código se borra: el correcto ya no sirve'
);
reset role;
update public.alumno_activacion set expira = now() - interval '1 minute' where dni = '88200012';
set local role anon;
select is(
  public.alumno_activar('88200012', (select codigo from public._t_cod where alumno_dni = '88200012'), '482913')->>'motivo',
  'codigo',
  'un código vencido no sirve'
);
select is(public.alumno_activar('88299999', '12345678', '482913')->>'motivo', 'codigo', 'un DNI que no existe responde lo mismo');
reset role;

select * from finish();
rollback;
