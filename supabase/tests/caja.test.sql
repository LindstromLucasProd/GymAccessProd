-- Tests de Caja y Productos (GA-14). Corren con: supabase test db  (necesita `supabase start`).
-- Todo pasa dentro de una transacción que se deshace al final: no deja nada en la base.
begin;
create extension if not exists pgtap with schema extensions;
select plan(264);

-- Cuentas de prueba: administrador, entrenador con permiso de cobro y entrenador sin permiso.
insert into auth.users (id, email, aud, role) values
  ('a1111111-1111-4111-8111-111111111111', 'admin.caja@test.local', 'authenticated', 'authenticated'),
  ('a2222222-2222-4222-8222-222222222222', 'cobra.caja@test.local', 'authenticated', 'authenticated'),
  ('a3333333-3333-4333-8333-333333333333', 'nocobra.caja@test.local', 'authenticated', 'authenticated');
insert into public.personal (usuario_id, nombre, rol, email, puede_alta) values
  ('a1111111-1111-4111-8111-111111111111', 'Admin Caja', 'administrador', 'admin.caja@test.local', false),
  ('a2222222-2222-4222-8222-222222222222', 'Entrenador que cobra', 'personal', 'cobra.caja@test.local', true),
  ('a3333333-3333-4333-8333-333333333333', 'Entrenador sin permiso', 'personal', 'nocobra.caja@test.local', false);

-- Con los datos del seed (si están cargados): el esperado agregado de cada día pendiente coincide con el de caja_resumen.
select set_config('request.jwt.claims', '{"sub":"a1111111-1111-4111-8111-111111111111","role":"authenticated"}', true);
select is((select count(*)::int from public.dias_sin_cerrar() d where d.esperado is distinct from (public.caja_resumen(d.dia)->>'esperado')::int),
  0, 'cada día pendiente del seed tiene el mismo esperado que caja_resumen');
select set_config('request.jwt.claims', '', true);

-- Base limpia de caja (los datos de prueba del seed se borran solo dentro de esta transacción).
delete from public.pagos; delete from public.cobros; delete from public.gastos; delete from public.retiros;
delete from public.cajas; delete from public.movimientos_stock; delete from public.productos;

-- Alumnos y productos de prueba (precios fijos para que el test no dependa de los planes cargados).
update public.planes set precio = 50000, activo = true where id = 'mensual';
update public.planes set precio = 135000, activo = true where id = 'trimestral';
insert into public.alumnos (dni, nombre, plan, vence, dia_ciclo) values
  ('88000001', 'Caja Uno', 'mensual', public.hoy_gimnasio() + 10, extract(day from public.hoy_gimnasio() + 10)::int),
  ('88000002', 'Caja Dos', 'mensual', public.hoy_gimnasio() - 5, extract(day from public.hoy_gimnasio() - 5)::int);
insert into public.productos (id, nombre, precio, stock, stock_minimo) values
  ('b1111111-1111-4111-8111-111111111111', 'Agua test', 1500, 10, 4),
  ('b2222222-2222-4222-8222-222222222222', 'Proteína test', 45000, 1, 1);

create function pg_temp.como(u text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true)
$$;

-- ── 1) Permisos ────────────────────────────────────────────────────────────
set local role anon;
select throws_ok($$ select public.cobrar('{"dni":"88000001","cuota":{"plan":"mensual","precio":50000},"pagos":[{"medio":"efectivo","monto":50000}]}') $$,
  '42501', null, 'anon no puede cobrar');
select throws_ok($$ select public.caja_resumen() $$, '42501', null, 'anon no ve la caja');
reset role;

select pg_temp.como('a3333333-3333-4333-8333-333333333333');
set local role authenticated;
select throws_ok($$ select public.cobrar('{"dni":"88000001","cuota":{"plan":"mensual","precio":50000},"pagos":[{"medio":"efectivo","monto":50000}]}') $$,
  'P0001', 'No tenés permiso para registrar cobros', 'un entrenador sin permiso no cobra');
select throws_ok($$ select * from public.deudas('88000001') $$, 'P0001', 'No tenés permiso para ver deudas', 'ni ve deudas');
reset role;

select pg_temp.como('a2222222-2222-4222-8222-222222222222');
set local role authenticated;
select is((select count(*)::int from public.cobros), 0, 'el entrenador no lee la tabla de cobros');
select is((select count(*)::int from public.listar_productos()), 2, 'el entrenador con permiso ve los productos para vender');
select throws_ok($$ select * from public.deudas() $$, 'P0001', 'Solo el administrador ve todas las deudas', 'el entrenador no ve todas las deudas');
select throws_ok($$ select public.caja_resumen() $$, 'P0001', 'Solo el administrador ve la caja', 'el entrenador no ve la caja');
select throws_ok($$ select public.registrar_gasto(1000, 'x', null, 'efectivo') $$, 'P0001', 'Solo el administrador puede registrar gastos',
  'el entrenador no registra gastos');
-- Tope de descuento del entrenador: hasta 30 %.
select throws_ok($$ select public.cobrar('{"dni":"88000001","cuota":{"plan":"mensual","precio":30000,"motivo":"Familiar"},"pagos":[{"medio":"efectivo","monto":30000}]}') $$,
  'P0001', 'El precio no puede ser menor al 70 % del plan. Para un descuento mayor, pedíselo al administrador',
  'el entrenador no puede hacer más de 30 % de descuento');
select lives_ok($$ select public.cobrar('{"dni":"88000001","cuota":{"plan":"mensual","precio":35000,"motivo":"Promo"},"pagos":[{"medio":"efectivo","monto":35000}]}') $$,
  'el entrenador cobra con 30 % de descuento');
reset role;

-- ── 2) Cobro completo, parcial y todo pendiente (administrador) ────────────
select pg_temp.como('a1111111-1111-4111-8111-111111111111');
set local role authenticated;

select throws_ok($$ select public.cobrar('{"dni":"88000001","cuota":{"plan":"mensual","precio":45000},"pagos":[{"medio":"efectivo","monto":45000}]}') $$,
  'P0001', 'Elegí el motivo del cambio de precio', 'cambiar el precio pide motivo');
select throws_ok($$ select public.cobrar('{"dni":"88000001","cuota":{"plan":"mensual","precio":50000},"pagos":[{"medio":"efectivo","monto":60000}]}') $$,
  'P0001', 'El pago es mayor a lo que hay que cobrar', 'no se puede pagar de más');
select throws_ok($$ select public.cobrar('{"dni":"88000001","cuota":{"plan":"mensual","precio":50000},"pagos":[{"medio":"efectivo","monto":20000},{"medio":"efectivo","monto":30000}]}') $$,
  'P0001', 'Los dos medios de pago tienen que ser distintos', 'dos medios iguales no');
select throws_ok($$ select public.cobrar('{"dni":"88000001","cuota":{"plan":"mensual","precio":50000},"pagos":[{"medio":"efectivo"}]}') $$,
  'P0001', 'Monto de pago inválido', 'un pago sin monto no pasa');
select throws_ok($$ select public.cobrar('{"dni":"88000001"}') $$, 'P0001', 'No hay nada para cobrar', 'un cobro vacío no pasa');

create temp table r as
select (public.cobrar('{"dni":"88000002","cuota":{"plan":"mensual","precio":50000},"pagos":[{"medio":"efectivo","monto":20000}]}')::jsonb) as j;
select is((select (j->>'debe')::int from r), 30000, 'pago parcial: queda debiendo 30.000');
select is((select saldo from public.deudas('88000002')), 30000, 'la deuda aparece en deudas() con su saldo');
select is((select concepto from public.deudas('88000002')), 'Mensual', 'la deuda dice qué se cobró');
select ok((select vence from public.alumnos where dni = '88000002') > public.hoy_gimnasio(), 'la cuota se renueva aunque el pago sea parcial');

create temp table r2 as
select (public.cobrar('{"dni":"88000001","cuota":{"plan":"mensual","precio":50000},"pagos":[]}')::jsonb) as j;
select is((select (j->>'debe')::int from r2), 50000, 'todo pendiente: debe el total');
select is((select count(*)::int from public.pagos where cobro_id = (select (j->>'cobro_id')::uuid from r2)), 0, 'todo pendiente no anota pagos');

-- ── 3) Deuda anterior incluida + producto + pago mixto ─────────────────────
create temp table r3 as
select (public.cobrar(json_build_object(
  'dni', '88000002',
  'productos', json_build_array(json_build_object('id', 'b2222222-2222-4222-8222-222222222222', 'cantidad', 1)),
  'deudas', json_build_array((select cobro_id from public.deudas('88000002'))),
  'pagos', json_build_array(json_build_object('medio', 'efectivo', 'monto', 40000), json_build_object('medio', 'transferencia', 'monto', 35000))
)::jsonb)::jsonb) as j;
select is((select (j->>'debe')::int from r3), 0, 'deuda + producto pagados completos');
select is((select count(*)::int from public.deudas('88000002')), 0, 'la deuda anterior queda saldada');
select is((select stock from public.productos where id = 'b2222222-2222-4222-8222-222222222222'), 0, 'la venta baja el stock');
-- La deuda vieja (30.000) se paga primero con el primer medio: 30.000 en efectivo al cobro viejo.
select is(
  (select string_agg(p.medio || ':' || p.monto, ',' order by p.medio) from public.pagos p
    where p.cobro_id = (select (j->>'cobro_id')::uuid from r)),
  'efectivo:20000,efectivo:30000', 'el pago de la deuda se anota en el cobro original');
select is(
  (select string_agg(p.medio || ':' || p.monto, ',' order by p.medio) from public.pagos p
    where p.cobro_id = (select (j->>'cobro_id')::uuid from r3)),
  'efectivo:10000,transferencia:35000', 'el resto va al cobro nuevo, con los dos medios');
select is(
  (select count(distinct grupo)::int from public.pagos where cobro_id = (select (j->>'cobro_id')::uuid from r3) and grupo is not null),
  1, 'los dos medios del cobro nuevo son un pago mixto (mismo grupo)');
select throws_ok($$ select public.cobrar('{"dni":"88000002","productos":[{"id":"b2222222-2222-4222-8222-222222222222","cantidad":1}],"pagos":[{"medio":"efectivo","monto":45000}]}') $$,
  'P0001', 'No hay stock suficiente de Proteína test (quedan 0)', 'sin stock no se vende');

-- ── 4) Venta sin alumno ────────────────────────────────────────────────────
select throws_ok($$ select public.cobrar('{"productos":[{"id":"b1111111-1111-4111-8111-111111111111","cantidad":2}],"pagos":[{"medio":"efectivo","monto":1000}]}') $$,
  'P0001', 'Una venta sin alumno se cobra completa', 'la venta sin alumno se cobra completa');
select throws_ok($$ select public.cobrar('{"cuota":{"plan":"mensual","precio":50000},"pagos":[{"medio":"efectivo","monto":50000}]}') $$,
  'P0001', 'Una venta sin alumno es solo de productos', 'sin alumno no hay cuota');
create temp table r4 as
select (public.cobrar('{"productos":[{"id":"b1111111-1111-4111-8111-111111111111","cantidad":2}],"pagos":[{"medio":"efectivo","monto":3000}]}')::jsonb) as j;
select is((select dni from public.cobros where id = (select (j->>'cobro_id')::uuid from r4)), null, 'la venta sin alumno no tiene DNI');
select is((select stock from public.productos where id = 'b1111111-1111-4111-8111-111111111111'), 8, 'baja el stock del agua');

-- ── 5) Anular ──────────────────────────────────────────────────────────────
select throws_ok(format('select public.anular_cobro(%L, %L)', (select (j->>'cobro_id') from r4), ' '),
  'P0001', 'Escribí el motivo de la anulación', 'anular pide motivo');
select lives_ok(format('select public.anular_cobro(%L, %L)', (select (j->>'cobro_id') from r4), 'Error de carga'), 'el administrador anula');
select is((select stock from public.productos where id = 'b1111111-1111-4111-8111-111111111111'), 10, 'anular devuelve el stock');
select ok((select bool_and(anulado) from public.pagos where cobro_id = (select (j->>'cobro_id')::uuid from r4)), 'los pagos del cobro anulado no cuentan');
select is((select count(*)::int from public.cobros where id = (select (j->>'cobro_id')::uuid from r4)), 1, 'el cobro anulado no se borra');

-- ── 6) Caja del día ────────────────────────────────────────────────────────
select lives_ok($$ select public.abrir_caja(20000) $$, 'se abre la caja con fondo');
select throws_ok($$ select public.abrir_caja(0) $$, 'P0001', 'La caja de hoy ya está abierta', 'no se abre dos veces');
select lives_ok($$ select public.registrar_gasto(8000, 'Artículos de limpieza', null, 'efectivo') $$, 'gasto en efectivo');
select is((select categoria from public.gastos where descripcion = 'Artículos de limpieza'), 'Otros', 'sin categoría queda Otros');
select lives_ok($$ select public.registrar_retiro(5000, 'Al banco', 'Admin') $$, 'retiro de efectivo');
-- Efectivo de hoy en esta transacción: 35.000 + 20.000 + 30.000 + 10.000 (la venta anulada no cuenta) = 95.000.
select is((public.caja_resumen()->>'ef_cobros')::int, 95000, 'la caja suma los cobros en efectivo del día (sin anulados)');
select is((public.caja_resumen()->>'esperado')::int, 20000 + 95000 - 8000 - 5000, 'esperado = fondo + cobros − gastos − retiros');
select is((public.cerrar_caja(public.hoy_gimnasio(), 101000, 'Faltan mil')->>'diferencia')::int, -1000, 'el cierre calcula la diferencia');
select throws_ok($$ select public.cerrar_caja(public.hoy_gimnasio(), 1, null) $$, 'P0001', 'Esa caja ya está cerrada', 'no se cierra dos veces');

-- ── 7) Productos ───────────────────────────────────────────────────────────
select lives_ok($$ select public.producto_reponer('b2222222-2222-4222-8222-222222222222', 6, 150000, true, 'transferencia') $$,
  'reponer con gasto');
select is((select categoria || ':' || monto from public.gastos where descripcion like 'Reposición: Proteína test%'),
  'Compra de productos:150000', 'la reposición queda como gasto de Compra de productos');
reset role;

-- Ayudas y datos fijos de las secciones siguientes. Sin usuario, los disparadores de caja no bloquean (como el seed).
create function pg_temp.msg_cerrada(d date) returns text language sql stable as $$
  select 'La caja del ' || to_char(d, 'DD/MM') || ' está cerrada. Un administrador tiene que reabrirla desde Cierres para cargar o anular movimientos en efectivo.'
$$;
grant execute on function pg_temp.msg_cerrada(date) to authenticated;
create function pg_temp.mediodia(n integer) returns timestamptz language sql stable as $$
  select ((public.hoy_gimnasio() - n)::timestamp + interval '12 hours') at time zone public.zona_gimnasio()
$$;
create function pg_temp.alumno(d text) returns text language sql stable as $$
  select a.plan || '|' || (a.vence - public.hoy_gimnasio()) || '|' || coalesce(a.dia_ciclo::text, 'null') from public.alumnos a where a.dni = d
$$;
grant execute on function pg_temp.alumno(text) to authenticated;

select set_config('request.jwt.claims', '', true);
insert into public.alumnos (dni, nombre, plan, vence, dia_ciclo) values
  ('88000011', 'Renueva', 'mensual', public.hoy_gimnasio() + 10, 7),
  ('88000012', 'Cobra', 'mensual', public.hoy_gimnasio() + 5, 9),
  ('88000013', 'Sin ciclo', 'mensual', public.hoy_gimnasio() + 5, null),
  ('88000014', 'Dos cobros', 'mensual', public.hoy_gimnasio() + 5, 12),
  ('88000015', 'Cobro viejo', 'trimestral', public.hoy_gimnasio() + 40, 3);
insert into public.cobros (id, dni, total, vence_antes, vence_despues) values
  ('c1111111-1111-4111-8111-111111111111', '88000015', 85000, public.hoy_gimnasio() + 5, public.hoy_gimnasio() + 40);
-- Un día anterior cerrado, con un gasto en efectivo y otro por transferencia.
insert into public.cajas (dia, fondo, abierta_en, cerrada_en, esperado, contado) values
  (public.hoy_gimnasio() - 8, 0, pg_temp.mediodia(8), pg_temp.mediodia(8), -700, 0);
insert into public.gastos (id, fecha, descripcion, medio, monto) values
  ('d1111111-1111-4111-8111-111111111111', public.hoy_gimnasio() - 8, 'Efectivo de un día cerrado', 'efectivo', 700),
  ('d2222222-2222-4222-8222-222222222222', public.hoy_gimnasio() - 8, 'Transferencia de un día cerrado', 'transferencia', 900);

-- ── 8) Tareas 2 y 3: anular vuelve atrás vencimiento, plan y día de ciclo ──
select pg_temp.como('a1111111-1111-4111-8111-111111111111');
set local role authenticated;

select lives_ok($$ select public.alta_alumno('88000010', 'Alta Caja', '', 'mensual', 'transferencia') $$, 'alta cobrada por transferencia');
select is((select vence_antes from public.cobros where dni = '88000010'), public.hoy_gimnasio() - 1, 'el alta guarda vence_antes = ayer');
select is((select vence_despues from public.cobros where dni = '88000010'), (select vence from public.alumnos where dni = '88000010'),
  'el alta guarda el vencimiento que dio');
select is((select plan_antes from public.cobros where dni = '88000010'), 'mensual', 'el alta guarda el plan');
select is((select dia_ciclo_antes from public.cobros where dni = '88000010'), (select dia_ciclo::int from public.alumnos where dni = '88000010'),
  'el alta guarda el día de ciclo');
select lives_ok(format('select public.anular_cobro(%L, %L)', (select id from public.cobros where dni = '88000010'), 'Alta por error'),
  'se anula el cobro del alta');
select is((select vence from public.alumnos where dni = '88000010'), public.hoy_gimnasio() - 1, 'anulado el alta, el alumno deja de estar al día');

select lives_ok($$ select public.registrar_cobro('88000011', 'trimestral', 'transferencia', 135000) $$, 'registrar_cobro con cambio de plan');
select is((select plan_antes || '|' || (vence_antes - public.hoy_gimnasio()) || '|' || dia_ciclo_antes from public.cobros where dni = '88000011'),
  'mensual|10|7', 'registrar_cobro guarda plan, vencimiento y ciclo anteriores');
select is((select vence_despues from public.cobros where dni = '88000011'), (select vence from public.alumnos where dni = '88000011'),
  'registrar_cobro guarda el vencimiento nuevo');
select lives_ok(format('select public.anular_cobro(%L, %L)', (select id from public.cobros where dni = '88000011'), 'Plan equivocado'),
  'se anula el cobro de registrar_cobro');
select is(pg_temp.alumno('88000011'), 'mensual|10|7', 'anular registrar_cobro restaura plan, vencimiento y ciclo');

create temp table r5 as
select (public.cobrar('{"dni":"88000012","cuota":{"plan":"trimestral","precio":135000},"pagos":[{"medio":"transferencia","monto":135000}]}')::jsonb) as j;
select is((select plan_antes || '|' || dia_ciclo_antes from public.cobros where id = (select (j->>'cobro_id')::uuid from r5)),
  'mensual|9', 'cobrar guarda plan y ciclo anteriores');
select is(pg_temp.alumno('88000012') like 'trimestral|%', true, 'cobrar cambia el plan');
select lives_ok(format('select public.anular_cobro(%L, %L)', (select j->>'cobro_id' from r5), 'Plan equivocado'), 'se anula el cobro');
select is(pg_temp.alumno('88000012'), 'mensual|5|9', 'anular cobrar restaura plan, vencimiento y ciclo');

create temp table r6 as
select (public.cobrar('{"dni":"88000013","cuota":{"plan":"trimestral","precio":135000},"pagos":[]}')::jsonb) as j;
select ok((select dia_ciclo is not null from public.alumnos where dni = '88000013'), 'el cobro le fija un día de ciclo');
select lives_ok(format('select public.anular_cobro(%L, %L)', (select j->>'cobro_id' from r6), 'Error'), 'se anula el cobro sin ciclo previo');
select is(pg_temp.alumno('88000013'), 'mensual|5|null', 'el día de ciclo vuelve a null');

create temp table r7 as
select (public.cobrar('{"dni":"88000014","cuota":{"plan":"trimestral","precio":135000},"pagos":[]}')::jsonb) as j;
create temp table r8 as
select (public.cobrar('{"dni":"88000014","cuota":{"plan":"anual","precio":300000},"pagos":[]}')::jsonb) as j;
select lives_ok(format('select public.anular_cobro(%L, %L)', (select j->>'cobro_id' from r7), 'Error'), 'se anula un cobro que ya se renovó');
select is((select plan from public.alumnos where dni = '88000014'), 'anual', 'si renovó después, el plan no se toca');
select is((select vence from public.alumnos where dni = '88000014'),
  (select vence_despues from public.cobros where id = (select (j->>'cobro_id')::uuid from r8)), 'si renovó después, el vencimiento no se toca');

select lives_ok($$ select public.anular_cobro('c1111111-1111-4111-8111-111111111111', 'Cobro viejo') $$, 'se anula un cobro sin plan_antes');
select is(pg_temp.alumno('88000015'), 'trimestral|5|3', 'un cobro viejo solo restaura el vencimiento');

-- ── 9) Caja cerrada: se frena el efectivo, no los otros medios (tarea 4) ───
-- La caja de hoy quedó cerrada en la sección 6, con 102.000 esperados.
select throws_ok($$ select public.cobrar('{"dni":"88000001","cuota":{"plan":"mensual","precio":50000},"pagos":[{"medio":"efectivo","monto":50000}]}') $$,
  'P0001', pg_temp.msg_cerrada(public.hoy_gimnasio()), 'caja cerrada: no entra un cobro en efectivo');
select throws_ok($$ select public.cobrar('{"dni":"88000001","cuota":{"plan":"mensual","precio":50000},"pagos":[{"medio":"transferencia","monto":30000},{"medio":"efectivo","monto":20000}]}') $$,
  'P0001', pg_temp.msg_cerrada(public.hoy_gimnasio()), 'caja cerrada: tampoco un pago mixto con efectivo');
select throws_ok($$ select public.registrar_cobro('88000011', 'mensual', 'efectivo', 50000) $$,
  'P0001', pg_temp.msg_cerrada(public.hoy_gimnasio()), 'caja cerrada: registrar_cobro en efectivo no pasa');
select is(pg_temp.alumno('88000011'), 'mensual|10|7', 'el cobro rechazado no extiende el vencimiento');
select throws_ok($$ select public.alta_alumno('88000016', 'No entra', '', 'mensual', 'efectivo') $$,
  'P0001', pg_temp.msg_cerrada(public.hoy_gimnasio()), 'caja cerrada: un alta en efectivo no pasa');
select is((select count(*)::int from public.alumnos where dni = '88000016'), 0, 'el alta rechazada no crea al alumno');
select throws_ok($$ select public.registrar_gasto(1000, 'No entra', null, 'efectivo') $$,
  'P0001', pg_temp.msg_cerrada(public.hoy_gimnasio()), 'caja cerrada: no entra un gasto en efectivo');
select throws_ok(format('select public.registrar_gasto(1000, %L, null, %L, %L)', 'Con fecha', 'efectivo', public.hoy_gimnasio() - 8),
  'P0001', pg_temp.msg_cerrada((public.hoy_gimnasio() - 8)::date), 'tampoco un gasto con fecha de otro día cerrado');
select throws_ok($$ select public.registrar_retiro(1000, 'No entra', 'Admin') $$,
  'P0001', pg_temp.msg_cerrada(public.hoy_gimnasio()), 'caja cerrada: no entra un retiro');
select throws_ok($$ select public.producto_reponer('b1111111-1111-4111-8111-111111111111', 5, 1000, true, 'efectivo') $$,
  'P0001', pg_temp.msg_cerrada(public.hoy_gimnasio()), 'caja cerrada: una reposición pagada en efectivo no pasa');
select is((select stock from public.productos where id = 'b1111111-1111-4111-8111-111111111111'), 10, 'la reposición rechazada no suma stock');
select throws_ok(format('select public.anular_cobro(%L, %L)', (select j->>'cobro_id' from r3), 'Error'),
  'P0001', pg_temp.msg_cerrada(public.hoy_gimnasio()), 'caja cerrada: no se anula un cobro con efectivo');
select is((select anulado_en from public.cobros where id = (select (j->>'cobro_id')::uuid from r3)), null, 'el cobro sigue vigente');
select throws_ok(format('select public.anular_gasto(%L, %L)', (select id from public.gastos where descripcion = 'Artículos de limpieza'), 'Error'),
  'P0001', pg_temp.msg_cerrada(public.hoy_gimnasio()), 'caja cerrada: no se anula un gasto en efectivo');
select throws_ok(format('select public.anular_retiro(%L, %L)', (select id from public.retiros where motivo = 'Al banco'), 'Error'),
  'P0001', pg_temp.msg_cerrada(public.hoy_gimnasio()), 'caja cerrada: no se anula un retiro');

select lives_ok($$ select public.cobrar('{"dni":"88000001","cuota":{"plan":"mensual","precio":50000},"pagos":[{"medio":"mercadopago","monto":50000}]}') $$,
  'caja cerrada: Mercado Pago no se bloquea');
select lives_ok($$ select public.registrar_gasto(1000, 'Por transferencia', null, 'transferencia') $$, 'caja cerrada: un gasto por transferencia no se bloquea');
select lives_ok($$ select public.anular_gasto('d2222222-2222-4222-8222-222222222222', 'Se cargó mal') $$,
  'caja cerrada: anular un gasto por transferencia no se bloquea');
reset role;

-- Cambios directos por SQL con usuario: se mira el día viejo y el nuevo, y solo lo que afecta el arqueo.
select throws_ok($$ update public.gastos set monto = 1 where id = 'd1111111-1111-4111-8111-111111111111' $$,
  'P0001', pg_temp.msg_cerrada((public.hoy_gimnasio() - 8)::date), 'cambiar el monto de un gasto de un día cerrado no pasa');
select throws_ok($$ update public.gastos set medio = 'efectivo', anulado_en = null, motivo_anulacion = null where id = 'd2222222-2222-4222-8222-222222222222' $$,
  'P0001', pg_temp.msg_cerrada((public.hoy_gimnasio() - 8)::date), 'pasar un gasto a efectivo en un día cerrado no pasa');
select lives_ok($$ update public.gastos set descripcion = 'Efectivo corregido' where id = 'd1111111-1111-4111-8111-111111111111' $$,
  'lo que no afecta el arqueo se puede corregir');
select set_config('request.jwt.claims', '', true);
select lives_ok($$ insert into public.retiros (fecha, monto, motivo, quien) values (pg_temp.mediodia(8), 1, 'Mantenimiento', 'SQL') $$,
  'sin usuario (seed o mantenimiento) no se bloquea');

-- ── 10) Reabrir la caja ────────────────────────────────────────────────────
set local role anon;
select throws_ok($$ select public.reabrir_caja(public.hoy_gimnasio(), 'x') $$, '42501', null, 'anon no reabre la caja');
select throws_ok($$ select public.anular_gasto('d1111111-1111-4111-8111-111111111111', 'x') $$, '42501', null, 'anon no anula gastos');
select throws_ok($$ select public.anular_retiro('d1111111-1111-4111-8111-111111111111', 'x') $$, '42501', null, 'anon no anula retiros');
select throws_ok($$ select * from public.dias_sin_cerrar() $$, '42501', null, 'anon no ve los días sin cerrar');
select throws_ok($$ select * from public.cajas_reaperturas $$, '42501', null, 'anon no lee las reaperturas');
reset role;

select pg_temp.como('a2222222-2222-4222-8222-222222222222');
set local role authenticated;
select throws_ok($$ select public.reabrir_caja(public.hoy_gimnasio(), 'x') $$, 'P0001', 'Solo el administrador puede reabrir la caja',
  'el entrenador no reabre la caja');
select throws_ok($$ select public.anular_gasto('d1111111-1111-4111-8111-111111111111', 'x') $$, 'P0001', 'Solo el administrador puede anular gastos',
  'el entrenador no anula gastos');
select throws_ok($$ select public.anular_retiro('d1111111-1111-4111-8111-111111111111', 'x') $$, 'P0001', 'Solo el administrador puede anular retiros',
  'el entrenador no anula retiros');
select throws_ok($$ select * from public.dias_sin_cerrar() $$, 'P0001', 'Solo el administrador ve las cajas sin cerrar',
  'el entrenador no ve los días sin cerrar');
select is((select count(*)::int from public.cajas_reaperturas), 0, 'el entrenador no lee las reaperturas');
select throws_ok($$ update public.gastos set monto = 1 $$, '42501', null, 'nadie edita gastos directo');
reset role;

select ok(not has_function_privilege('authenticated', 'public.exigir_caja_abierta(date)', 'execute'), 'exigir_caja_abierta es interna');
select ok(not has_function_privilege('authenticated', 'public.pagos_exigir_caja()', 'execute'), 'el disparador de pagos es interno');
select ok(not has_function_privilege('authenticated', 'public.gastos_exigir_caja()', 'execute'), 'el disparador de gastos es interno');
select ok(not has_function_privilege('authenticated', 'public.retiros_exigir_caja()', 'execute'), 'el disparador de retiros es interno');
select ok(not has_function_privilege('authenticated', 'public.anotar_pagos(text, text, text, integer, text, integer)', 'execute'), 'anotar_pagos sigue siendo interna');

select pg_temp.como('a1111111-1111-4111-8111-111111111111');
set local role authenticated;
select throws_ok($$ select public.reabrir_caja(public.hoy_gimnasio(), '   ') $$, 'P0001', 'Escribí el motivo de la reapertura', 'reabrir pide motivo');
select throws_ok(format('select public.reabrir_caja(public.hoy_gimnasio(), %L)', repeat('x', 201)), 'P0001', 'El motivo es muy largo', 'el motivo tiene tope');
select throws_ok($$ select public.reabrir_caja(public.hoy_gimnasio() - 1, 'x') $$, 'P0001', 'Esa caja no está cerrada', 'no se reabre una caja que no existe');
select lives_ok($$ select public.reabrir_caja(public.hoy_gimnasio(), '  Faltó cargar un cobro  ') $$, 'el administrador reabre la caja');
select throws_ok($$ select public.reabrir_caja(public.hoy_gimnasio(), 'x') $$, 'P0001', 'Esa caja no está cerrada', 'no se reabre dos veces');
select is((select motivo || '|' || esperado_anterior || '|' || contado_anterior || '|' || observacion_anterior
             from public.cajas_reaperturas where dia = public.hoy_gimnasio()),
  'Faltó cargar un cobro|102000|101000|Faltan mil', 'la reapertura guarda el motivo y la foto del cierre');
select ok((select cerrada_en_anterior is not null and cerrada_por_anterior = 'a1111111-1111-4111-8111-111111111111'
             and reabierta_por = 'a1111111-1111-4111-8111-111111111111'
             from public.cajas_reaperturas where dia = public.hoy_gimnasio()), 'guarda quién y cuándo cerró, y quién reabrió');
select ok((select cerrada_en is null and cerrada_por is null and esperado is null and contado is null and observacion is null
             from public.cajas where dia = public.hoy_gimnasio()), 'la caja queda sin datos de cierre');
select is((select fondo from public.cajas where dia = public.hoy_gimnasio()), 20000, 'el fondo se conserva');
select ok((select abierta_en is not null from public.cajas where dia = public.hoy_gimnasio()), 'la caja queda abierta');
select is((public.caja_resumen()->>'esperado')::int, 102000, 'reabierta, el esperado sigue igual');
select ok(exists (select 1 from public.auditoria where tabla = 'cajas_reaperturas' and operacion = 'INSERT'), 'la reapertura queda en auditoría');

-- Reabierta se puede operar en efectivo, y al cerrar vale el esperado nuevo.
create temp table r9 as
select (public.cobrar('{"dni":"88000001","cuota":{"plan":"mensual","precio":50000},"pagos":[{"medio":"efectivo","monto":50000}]}')::jsonb) as j;
select is((public.caja_resumen()->>'esperado')::int, 152000, 'reabierta entra un cobro en efectivo');
select lives_ok(format('select public.anular_cobro(%L, %L)', (select j->>'cobro_id' from r9), 'Error'), 'reabierta se anula un cobro en efectivo');
select is((public.caja_resumen()->>'esperado')::int, 102000, 'el cobro anulado sale del esperado');
select lives_ok($$ select public.cobrar('{"dni":"88000001","cuota":{"plan":"mensual","precio":10000,"motivo":"Promo"},"pagos":[{"medio":"efectivo","monto":10000}]}') $$,
  'reabierta se carga el cobro que faltaba');
select lives_ok($$ select public.registrar_gasto(1000, 'Gasto tras reabrir', null, 'efectivo') $$, 'reabierta entra un gasto en efectivo');
select lives_ok($$ select public.registrar_retiro(2000, 'Retiro tras reabrir', 'Admin') $$, 'reabierta entra un retiro');

-- ── 11) Anular gastos y retiros (tarea 6) ──────────────────────────────────
select throws_ok(format('select public.anular_gasto(%L, %L)', (select id from public.gastos where descripcion = 'Artículos de limpieza'), ' '),
  'P0001', 'Escribí el motivo de la anulación', 'anular un gasto pide motivo');
select throws_ok(format('select public.anular_retiro(%L, %L)', (select id from public.retiros where motivo = 'Al banco'), repeat('x', 201)),
  'P0001', 'El motivo es muy largo', 'el motivo del retiro tiene tope');
select throws_ok($$ select public.anular_gasto('f0000000-0000-4000-8000-000000000000', 'x') $$, 'P0001', 'No se encontró el gasto', 'gasto inexistente');
select throws_ok($$ select public.anular_retiro('f0000000-0000-4000-8000-000000000000', 'x') $$, 'P0001', 'No se encontró el retiro', 'retiro inexistente');
select lives_ok(format('select public.anular_gasto(%L, %L)', (select id from public.gastos where descripcion = 'Artículos de limpieza'), '  Se cargó mal  '),
  'se anula un gasto en efectivo');
select lives_ok(format('select public.anular_retiro(%L, %L)', (select id from public.retiros where motivo = 'Al banco'), 'No se retiró'),
  'se anula un retiro');
select throws_ok(format('select public.anular_gasto(%L, %L)', (select id from public.gastos where descripcion = 'Artículos de limpieza'), 'x'),
  'P0001', 'Ese gasto ya está anulado', 'un gasto no se anula dos veces');
select throws_ok(format('select public.anular_retiro(%L, %L)', (select id from public.retiros where motivo = 'Al banco'), 'x'),
  'P0001', 'Ese retiro ya está anulado', 'un retiro no se anula dos veces');
select is((select motivo_anulacion from public.gastos where descripcion = 'Artículos de limpieza'), 'Se cargó mal', 'el gasto anulado sigue, con su motivo');
select is((select anulado_por from public.retiros where motivo = 'Al banco'), 'a1111111-1111-4111-8111-111111111111'::uuid, 'el retiro anulado guarda quién');
select ok(exists (select 1 from public.auditoria a join public.gastos g on a.clave = g.id::text
                   where a.tabla = 'gastos' and a.operacion = 'UPDATE' and g.descripcion = 'Artículos de limpieza'
                     and a.despues->>'motivo_anulacion' = 'Se cargó mal'), 'la anulación queda en auditoría');
select is((public.caja_resumen()->>'n_ef_gastos')::int, 1, 'el gasto anulado no cuenta en la caja');
select is((public.caja_resumen()->>'n_retiros')::int, 1, 'el retiro anulado no cuenta en la caja');
select lives_ok(format('select public.anular_gasto(%L, %L)', (select id from public.gastos where descripcion like 'Reposición: Proteína test%'), 'Factura repetida'),
  'se anula un gasto de reposición');
select is((select stock from public.productos where id = 'b2222222-2222-4222-8222-222222222222'), 6, 'anular la reposición no toca el stock');

-- Esperado nuevo: 20.000 + (95.000 + 10.000) − 1.000 − 2.000.
select is((public.caja_resumen()->>'esperado')::int, 122000, 'el esperado refleja lo cargado y lo anulado');
select is((public.cerrar_caja(public.hoy_gimnasio(), 122000, 'Ahora sí')->>'diferencia')::int, 0, 'se vuelve a cerrar con el esperado nuevo');
select is((select esperado from public.cajas where dia = public.hoy_gimnasio()), 122000, 'el cierre guarda el esperado nuevo');
select throws_ok($$ select public.registrar_retiro(1000, 'No entra', 'Admin') $$,
  'P0001', pg_temp.msg_cerrada(public.hoy_gimnasio()), 'cerrada de nuevo, vuelve a bloquear');
select lives_ok($$ select public.reabrir_caja(public.hoy_gimnasio(), 'Segunda revisión') $$, 'se puede reabrir otra vez');
select is((select count(*)::int from public.cajas_reaperturas where dia = public.hoy_gimnasio()), 2, 'quedan las dos reaperturas');
select is((select esperado_anterior from public.cajas_reaperturas where motivo = 'Segunda revisión'), 122000, 'la segunda guarda su propia foto');
reset role;

-- ── 12) Días sin cerrar (tarea 9) ──────────────────────────────────────────
-- El inicio de la Caja es hoy − 8 (caja cerrada y retiro de ese día). Antes de ese día no se mira.
select set_config('request.jwt.claims', '', true);
insert into public.cajas (dia, fondo, abierta_en) values (public.hoy_gimnasio() - 2, 0, pg_temp.mediodia(2));
insert into public.cajas (dia, fondo, abierta_en, cerrada_en, esperado, contado) values
  (public.hoy_gimnasio() - 4, 0, pg_temp.mediodia(4), pg_temp.mediodia(4), 500, 500);
insert into public.pagos (monto, medio, fecha) values
  (500, 'efectivo', pg_temp.mediodia(3)),        -- sin caja: aparece
  (500, 'efectivo', pg_temp.mediodia(4)),        -- con cierre: no aparece
  (500, 'transferencia', pg_temp.mediodia(5)),   -- no es efectivo: no aparece
  (500, 'efectivo', pg_temp.mediodia(9));        -- antes de la primera caja: no aparece
insert into public.pagos (monto, medio, fecha, anulado) values (500, 'efectivo', pg_temp.mediodia(7), true);   -- anulado: no aparece
insert into public.retiros (fecha, monto, motivo, quien, anulado_en, motivo_anulacion) values
  (pg_temp.mediodia(6), 500, 'Anulado', 'SQL', now(), 'Error');                                                 -- anulado: no aparece

select pg_temp.como('a1111111-1111-4111-8111-111111111111');
set local role authenticated;
select is((select array_agg(d.dia order by d.dia desc) from public.dias_sin_cerrar() d),
  array[public.hoy_gimnasio() - 2, public.hoy_gimnasio() - 3], 'días sin cerrar: solo los que faltan, sin hoy');
select is((select dia from public.dias_sin_cerrar() limit 1), public.hoy_gimnasio() - 2, 'el primero es el más reciente');
select is((select abierta from public.dias_sin_cerrar() d where d.dia = public.hoy_gimnasio() - 2), true, 'una caja abierta sin cerrar figura como abierta');
select is((select abierta from public.dias_sin_cerrar() d where d.dia = public.hoy_gimnasio() - 3), false, 'un día con efectivo y sin caja figura como no abierta');
select lives_ok($$ select public.cerrar_caja(public.hoy_gimnasio() - 3, 500, null) $$, 'se puede cerrar un día que nunca se abrió');
select is((select array_agg(d.dia) from public.dias_sin_cerrar() d), array[public.hoy_gimnasio() - 2], 'el día cerrado deja de figurar');
reset role;

-- Sin ninguna caja, el inicio sale del movimiento más viejo (el retiro de hoy − 8).
select set_config('request.jwt.claims', '', true);
delete from public.cajas;
select pg_temp.como('a1111111-1111-4111-8111-111111111111');
set local role authenticated;
select is((select array_agg(d.dia order by d.dia desc) from public.dias_sin_cerrar() d),
  array[public.hoy_gimnasio() - 3, public.hoy_gimnasio() - 4, public.hoy_gimnasio() - 8], 'sin cajas: arranca en el movimiento más viejo');
reset role;

-- ── 13) Anular renovaciones en cualquier orden ─────────────────────────────
-- Todo el test corre en una transacción (now() no cambia): cada renovación recibe su propia fecha.
update public.planes set precio = 6000, activo = true where id = 'dia';
insert into public.alumnos (dni, nombre, plan, vence, dia_ciclo) values
  ('88000021', 'Cadena uno', 'mensual', public.hoy_gimnasio() + 5, 15),
  ('88000022', 'Cadena dos', 'mensual', public.hoy_gimnasio() + 5, 15),
  ('88000023', 'Cadena tres', 'mensual', public.hoy_gimnasio() + 5, 15),
  ('88000024', 'Cadena cuatro', 'mensual', public.hoy_gimnasio() + 5, 15),
  ('88000025', 'Cadena cinco', 'mensual', public.hoy_gimnasio() + 5, 15);
create temp table cadena (clave text primary key, id uuid not null);
create function pg_temp.renovar(k text, d text, p text, minutos integer) returns void language plpgsql as $$
declare v uuid;
begin
  v := (public.cobrar(jsonb_build_object('dni', d, 'pagos', '[]'::jsonb, 'cuota',
         jsonb_build_object('plan', p, 'precio', (select precio from public.planes where id = p))))->>'cobro_id')::uuid;
  update public.cobros set fecha = now() - make_interval(mins => minutos) where id = v;
  insert into cadena values (k, v);
end $$;
create function pg_temp.anular(k text) returns text language sql as $$
  select format('select public.anular_cobro(%L, %L)', (select id from cadena where clave = k), 'Error de carga')
$$;
create function pg_temp.dejo(k text) returns date language sql stable as $$
  select c.vence_despues from public.cobros c where c.id = (select id from cadena where clave = k)
$$;
create function pg_temp.vence(d text) returns date language sql stable as $$
  select a.vence from public.alumnos a where a.dni = d
$$;
select pg_temp.como('a1111111-1111-4111-8111-111111111111');

select pg_temp.renovar('1a', '88000021', 'trimestral', 20), pg_temp.renovar('1b', '88000021', 'trimestral', 10);
select lives_ok(pg_temp.anular('1a'), 'A y B: se anula primero A');
select is(pg_temp.vence('88000021'), pg_temp.dejo('1b'), 'con B viva, anular A no mueve el vencimiento');
select lives_ok(pg_temp.anular('1b'), 'A y B: después se anula B');
select is(pg_temp.alumno('88000021'), 'mensual|5|15', 'anular A y después B vuelve a plan, vencimiento y ciclo originales');

select pg_temp.renovar('2a', '88000022', 'trimestral', 20), pg_temp.renovar('2b', '88000022', 'trimestral', 10);
select lives_ok(pg_temp.anular('2b'), 'B y A: se anula primero B');
select is(pg_temp.vence('88000022'), pg_temp.dejo('2a'), 'anulada B, queda el vencimiento de A');
select lives_ok(pg_temp.anular('2a'), 'B y A: después se anula A');
select is(pg_temp.alumno('88000022'), 'mensual|5|15', 'anular B y después A vuelve a plan, vencimiento y ciclo originales');

select pg_temp.renovar('3a', '88000023', 'trimestral', 30), pg_temp.renovar('3b', '88000023', 'trimestral', 20),
       pg_temp.renovar('3c', '88000023', 'trimestral', 10);
select lives_ok(pg_temp.anular('3a'), 'A, B y C: se anula A');
select lives_ok(pg_temp.anular('3b'), 'A, B y C: se anula B');
select is(pg_temp.vence('88000023'), pg_temp.dejo('3c'), 'con C viva, anular A y B no cambia el vencimiento');
select lives_ok(pg_temp.anular('3c'), 'A, B y C: se anula C');
select is(pg_temp.alumno('88000023'), 'mensual|5|15', 'al anular C vuelve todo al original');

select pg_temp.renovar('4a', '88000024', 'trimestral', 30), pg_temp.renovar('4b', '88000024', 'trimestral', 20),
       pg_temp.renovar('4c', '88000024', 'trimestral', 10);
select lives_ok(pg_temp.anular('4a'), 'A anulada, B viva: se anula A');
select lives_ok(pg_temp.anular('4c'), 'A anulada, B viva: se anula C');
select is(pg_temp.vence('88000024'), pg_temp.dejo('4b'), 'B viva corta la cadena: queda su vencimiento');
select lives_ok(pg_temp.anular('4b'), 'al final se anula B');
select is(pg_temp.alumno('88000024'), 'mensual|5|15', 'anulada B, la cadena sigue hasta el original');

-- Un día suelto con cuota vigente no mueve el vencimiento: sigue vivo y tiene que cortar la cadena aunque comparta fecha de vencimiento.
select pg_temp.renovar('5a', '88000025', 'trimestral', 30), pg_temp.renovar('5d', '88000025', 'dia', 20),
       pg_temp.renovar('5c', '88000025', 'trimestral', 10);
select lives_ok(pg_temp.anular('5a'), 'con un día suelto vivo: se anula el primero');
select lives_ok(pg_temp.anular('5c'), 'con un día suelto vivo: se anula el último');
select is(pg_temp.vence('88000025'), pg_temp.dejo('5d'), 'el cobro vivo con el mismo vencimiento corta la cadena');
select is((select plan from public.alumnos where dni = '88000025'), 'dia', 'queda el plan del cobro vivo');

insert into public.alumnos (dni, nombre, plan, vence, dia_ciclo) values
  ('88000026', 'Renovación y día', 'mensual', public.hoy_gimnasio() + 5, 15),
  ('88000027', 'Renovación y venta', 'mensual', public.hoy_gimnasio() + 5, 15),
  ('88000028', 'Misma fecha', 'trimestral', public.hoy_gimnasio() + 60, 20);

-- Un cobro de cuota vivo posterior impide restaurar; al anularlo, la cadena revierte también la renovación.
select pg_temp.renovar('6r', '88000026', 'trimestral', 20), pg_temp.renovar('6d', '88000026', 'dia', 10);
create temp table foto6 as select pg_temp.alumno('88000026') as estado;
select lives_ok(pg_temp.anular('6r'), 'renovación + día suelto vivo: se anula la renovación');
select is(pg_temp.alumno('88000026'), (select estado from foto6), 'con el día suelto vivo no cambian vencimiento, plan ni ciclo');
select lives_ok(pg_temp.anular('6d'), 'después se anula el día suelto');
select is(pg_temp.alumno('88000026'), 'mensual|5|15', 'anulado el día suelto, vuelve todo al original');

-- Una venta posterior sin cuota no es una renovación: no impide restaurar.
select pg_temp.renovar('7r', '88000027', 'trimestral', 20);
select lives_ok($$ select public.cobrar('{"dni":"88000027","productos":[{"id":"b1111111-1111-4111-8111-111111111111","cantidad":1}],"pagos":[]}') $$,
  'venta de un producto después de la renovación');
select lives_ok(pg_temp.anular('7r'), 'se anula la renovación con la venta viva');
select is(pg_temp.alumno('88000027'), 'mensual|5|15', 'una venta sin cuota no impide restaurar');

-- Misma fecha (now() se repite dentro de una transacción): decide el orden de carga, aunque los id digan lo contrario.
insert into public.cobros (id, dni, fecha, total, vence_antes, vence_despues, plan_antes, dia_ciclo_antes) values
  ('c2222222-2222-4222-8222-000000000002', '88000028', now() - interval '5 minutes', 1000,
   public.hoy_gimnasio() + 5, public.hoy_gimnasio() + 30, 'mensual', 15);
insert into public.cobros (id, dni, fecha, total, vence_antes, vence_despues, plan_antes, dia_ciclo_antes) values
  ('c2222222-2222-4222-8222-000000000001', '88000028', now() - interval '5 minutes', 1000,
   public.hoy_gimnasio() + 30, public.hoy_gimnasio() + 60, 'trimestral', 20);
insert into cadena values ('8x', 'c2222222-2222-4222-8222-000000000002'), ('8y', 'c2222222-2222-4222-8222-000000000001');
select lives_ok(pg_temp.anular('8x'), 'misma fecha: se anula el primero que se cargó');
select is(pg_temp.alumno('88000028'), 'trimestral|60|20', 'misma fecha: el segundo sigue vivo y frena la restauración');
select lives_ok(pg_temp.anular('8y'), 'misma fecha: se anula el segundo');
select is(pg_temp.alumno('88000028'), 'mensual|5|15', 'misma fecha: la cadena llega al original');

-- Fecha invertida (dos cobros solapados): el segundo en tomar el lock tiene fecha anterior, pero `orden` manda.
insert into public.alumnos (dni, nombre, plan, vence, dia_ciclo) values ('88000029', 'Fecha invertida', 'mensual', public.hoy_gimnasio() + 5, 15);
select pg_temp.renovar('9a', '88000029', 'trimestral', 10);
select pg_temp.renovar('9b', '88000029', 'trimestral', 20);
select lives_ok(pg_temp.anular('9a'), 'fecha invertida: se anula el primero en orden');
select lives_ok(pg_temp.anular('9b'), 'fecha invertida: se anula el segundo en orden');
select is(pg_temp.alumno('88000029'), 'mensual|5|15', 'fecha invertida: vuelve todo al original');

-- La secuencia de `orden` no está abierta a la API; los cobros la usan a través de las funciones.
select ok(not has_sequence_privilege('anon', 'public.cobros_orden_seq', 'usage, select, update'), 'anon no toca la secuencia de orden');
select ok(not has_sequence_privilege('authenticated', 'public.cobros_orden_seq', 'usage, select, update'), 'authenticated no toca la secuencia de orden');
set local role authenticated;
select throws_ok($$ select nextval('public.cobros_orden_seq') $$, '42501', null, 'un usuario no puede avanzar la secuencia');
reset role;

-- ── 14) Inicio estable de la Caja, gastos anteriores y esperado pendiente ──
select set_config('request.jwt.claims', '', true);
delete from public.pagos; delete from public.cobros; delete from public.gastos; delete from public.retiros; delete from public.cajas;
create function pg_temp.pendientes() returns text language sql stable as $$
  select string_agg((public.hoy_gimnasio() - d.dia)::text, ',' order by d.dia desc) from public.dias_sin_cerrar() d
$$;
grant execute on function pg_temp.pendientes() to authenticated;
create function pg_temp.msg_inicio() returns text language sql immutable as $$
  select 'No se puede cargar un gasto en efectivo de antes de empezar a usar la Caja. Cargalo con otro medio.'::text
$$;
grant execute on function pg_temp.msg_inicio() to authenticated;
select pg_temp.como('a1111111-1111-4111-8111-111111111111');

select is(public.caja_inicio(), null::date, 'sin datos no hay inicio');
select ok(not has_function_privilege('authenticated', 'public.caja_inicio()', 'execute'), 'caja_inicio es interna');
set local role authenticated;
select is((select count(*)::int from public.dias_sin_cerrar()), 0, 'sin inicio no hay días pendientes');
select throws_ok(format('select public.registrar_gasto(1000, %L, null, %L, %L)', 'Antes', 'efectivo', public.hoy_gimnasio() - 1),
  'P0001', pg_temp.msg_inicio(), 'sin inicio, un gasto en efectivo atrasado se rechaza');
select lives_ok($$ select public.producto_reponer('b1111111-1111-4111-8111-111111111111', 1, 1000, true, 'efectivo') $$,
  'reponer con gasto en efectivo (usa hoy) sigue funcionando');
select lives_ok(format('select public.registrar_gasto(1000, %L, null, %L, %L)', 'Atrasado', 'transferencia', public.hoy_gimnasio() - 20),
  'un gasto atrasado por transferencia se permite');
reset role;
select is(public.caja_inicio(), public.hoy_gimnasio(), 'un gasto atrasado no corre el inicio');

select set_config('request.jwt.claims', '', true);
insert into public.retiros (fecha, monto, motivo, quien) values (pg_temp.mediodia(10), 1000, 'Pendiente', 'SQL');
select is(public.caja_inicio(), public.hoy_gimnasio() - 10, 'el inicio toma el retiro más viejo');
insert into public.cobros (fecha, total) values (pg_temp.mediodia(12), 100);
select is(public.caja_inicio(), public.hoy_gimnasio() - 12, 'el inicio toma el cobro más viejo');
insert into public.cajas (dia, fondo, abierta_en, cerrada_en, esperado, contado) values
  (public.hoy_gimnasio() - 14, 0, pg_temp.mediodia(14), pg_temp.mediodia(14), 0, 0);
select is(public.caja_inicio(), public.hoy_gimnasio() - 14, 'el inicio toma la caja más vieja');
insert into public.gastos (fecha, descripcion, medio, monto, creado) values
  (public.hoy_gimnasio() - 15, 'Viejo', 'transferencia', 500, pg_temp.mediodia(15));
select is(public.caja_inicio(), public.hoy_gimnasio() - 15, 'el inicio toma el gasto cargado primero');
insert into public.pagos (monto, medio, fecha) values (500, 'efectivo', pg_temp.mediodia(5));
insert into public.cajas (dia, fondo, abierta_en) values (public.hoy_gimnasio() - 3, 2000, pg_temp.mediodia(3));

select pg_temp.como('a1111111-1111-4111-8111-111111111111');
set local role authenticated;
select throws_ok(format('select public.registrar_gasto(1000, %L, null, %L, %L)', 'Antes', 'efectivo', public.hoy_gimnasio() - 16),
  'P0001', pg_temp.msg_inicio(), 'un gasto en efectivo anterior al inicio se rechaza');
select lives_ok(format('select public.registrar_gasto(1000, %L, null, %L, %L)', 'Antes', 'transferencia', public.hoy_gimnasio() - 16),
  'el mismo gasto por transferencia se permite');
select lives_ok(format('select public.registrar_gasto(700, %L, null, %L, %L)', 'Límite', 'efectivo', public.hoy_gimnasio() - 15),
  'en el día de inicio el efectivo se permite');
reset role;
select is(public.caja_inicio(), public.hoy_gimnasio() - 15, 'cargar gastos atrasados no movió el inicio');
set local role authenticated;

select is(pg_temp.pendientes(), '3,5,10,15', 'días pendientes, del más reciente al más viejo');
select is((select d.esperado from public.dias_sin_cerrar() d where d.dia = public.hoy_gimnasio() - 3), 2000, 'esperado de una caja abierta: su fondo');
select is((select d.esperado from public.dias_sin_cerrar() d where d.dia = public.hoy_gimnasio() - 5), 500, 'esperado con un cobro en efectivo');
select is((select d.esperado from public.dias_sin_cerrar() d where d.dia = public.hoy_gimnasio() - 10), -1000, 'esperado con un retiro');
select is((select d.esperado from public.dias_sin_cerrar() d where d.dia = public.hoy_gimnasio() - 15), -700, 'esperado con un gasto en efectivo');
select is((select d.abierta from public.dias_sin_cerrar() d where d.dia = public.hoy_gimnasio() - 3), true, 'la caja con apertura figura abierta');
select is((select d.abierta from public.dias_sin_cerrar() d where d.dia = public.hoy_gimnasio() - 10), false, 'el día sin caja figura sin abrir');

-- La caja de hoy: cerrada sin abrir, reabierta, con fondo y cerrada otra vez. Nada de eso oculta los días anteriores.
select lives_ok($$ select public.cerrar_caja(public.hoy_gimnasio(), 0, null) $$, 'se cierra la caja de hoy sin abrirla');
select is(pg_temp.pendientes(), '3,5,10,15', 'cerrar la caja de hoy no oculta los días anteriores');
select lives_ok($$ select public.reabrir_caja(public.hoy_gimnasio(), 'Faltó cargar el fondo') $$, 'se reabre la caja cerrada sin abrir');
select ok((select abierta_en is null and abierta_por is null from public.cajas where dia = public.hoy_gimnasio()), 'reabrir no inventa una apertura');
select lives_ok($$ select public.abrir_caja(3000) $$, 'la caja reabierta sin apertura acepta el fondo');
select is((public.caja_resumen()->>'fondo')::int, 3000, 'el fondo queda cargado');
select is((public.caja_resumen()->>'esperado')::int, 2000, 'el esperado incluye el fondo (3.000 − 1.000 de la reposición)');
select is(pg_temp.pendientes(), '3,5,10,15', 'abrir la caja de hoy no oculta los días anteriores');
select is((public.cerrar_caja(public.hoy_gimnasio(), 2000, null)->>'diferencia')::int, 0, 'se cierra con el fondo incluido');
select is(pg_temp.pendientes(), '3,5,10,15', 'cerrar de nuevo la caja de hoy tampoco los oculta');

-- Cerrar un día pendiente no oculta los otros, aunque sea el más viejo.
select lives_ok($$ select public.cerrar_caja(public.hoy_gimnasio() - 15, 0, null) $$, 'se cierra el día pendiente más viejo');
select is(pg_temp.pendientes(), '3,5,10', 'cerrar el más viejo no oculta los otros');
select lives_ok($$ select public.cerrar_caja(public.hoy_gimnasio() - 5, 500, null) $$, 'se cierra un día del medio');
select is(pg_temp.pendientes(), '3,10', 'cerrar uno del medio no oculta los otros');

-- Un día anterior cerrado sin abrir y reabierto vuelve a figurar, aunque no tenga apertura ni movimientos.
select lives_ok($$ select public.cerrar_caja(public.hoy_gimnasio() - 7, 0, null) $$, 'se cierra un día sin movimientos');
select is(pg_temp.pendientes(), '3,10', 'cerrado, no figura');
select lives_ok($$ select public.reabrir_caja(public.hoy_gimnasio() - 7, 'Revisar') $$, 'se reabre ese día');
select is(pg_temp.pendientes(), '3,7,10', 'reabierto sin apertura, vuelve a figurar');
select is((select d.abierta from public.dias_sin_cerrar() d where d.dia = public.hoy_gimnasio() - 7), false, 'figura sin apertura');
select is((select d.esperado from public.dias_sin_cerrar() d where d.dia = public.hoy_gimnasio() - 7), 0, 'con esperado 0');
select lives_ok($$ select public.cerrar_caja(public.hoy_gimnasio() - 7, 0, null) $$, 'se vuelve a cerrar');
select is(pg_temp.pendientes(), '3,10', 'cerrado otra vez, deja de figurar');

-- No se puede cerrar antes del inicio: esa fila lo correría hacia atrás.
select throws_ok($$ select public.cerrar_caja(public.hoy_gimnasio() - 16, 0, null) $$,
  'P0001', 'No se puede cerrar una caja de antes de empezar a usar la Caja.', 'cerrar un día anterior al inicio se rechaza');
select is((select count(*)::int from public.cajas where dia = public.hoy_gimnasio() - 16), 0, 'el cierre rechazado no crea la caja');
select is(pg_temp.pendientes(), '3,10', 'el cierre rechazado no cambia los pendientes');
reset role;
select is(public.caja_inicio(), public.hoy_gimnasio() - 15, 'el cierre rechazado no cambia el inicio');
set local role authenticated;
select lives_ok($$ select public.cerrar_caja(public.hoy_gimnasio() - 10, 0, null) $$, 'cerrar un día pendiente dentro del rango funciona');
select is(pg_temp.pendientes(), '3', 'ese día deja de figurar');
reset role;

-- Sin ningún dato tampoco se puede crear un inicio atrasado.
select set_config('request.jwt.claims', '', true);
delete from public.pagos; delete from public.cobros; delete from public.gastos; delete from public.retiros; delete from public.cajas;
select pg_temp.como('a1111111-1111-4111-8111-111111111111');
select is(public.caja_inicio(), null::date, 'sin datos vuelve a no haber inicio');
set local role authenticated;
select throws_ok($$ select public.cerrar_caja(public.hoy_gimnasio() - 1, 0, null) $$,
  'P0001', 'No se puede cerrar una caja de antes de empezar a usar la Caja.', 'sin datos, cerrar ayer se rechaza');
reset role;
select is(public.caja_inicio(), null::date, 'el rechazo no crea un inicio');
set local role authenticated;
select lives_ok($$ select public.cerrar_caja(public.hoy_gimnasio(), 0, null) $$, 'sin datos, cerrar hoy funciona');
reset role;
select is(public.caja_inicio(), public.hoy_gimnasio(), 'cerrar hoy deja el inicio en hoy');

-- ── 15) El día del gimnasio por rango de instantes ─────────────────────────
-- En cada zona permitida, el rango de cada día empieza justo en su primer instante local (también con cambio de horario).
select is((select count(*)::int
  from unnest(array['America/Argentina/Buenos_Aires', 'America/Montevideo', 'America/Santiago', 'America/Asuncion', 'America/La_Paz',
                    'America/Sao_Paulo', 'America/Lima', 'America/Bogota', 'America/Mexico_City', 'Europe/Madrid']) z
  cross join lateral generate_series('2024-01-01'::date, '2030-12-31'::date, interval '1 day') g(t)
  cross join lateral (select g.t::date as d, (g.t::date::timestamp at time zone z) as ini) x
  where (x.ini at time zone z)::date <> x.d
     or ((x.ini - interval '1 microsecond') at time zone z)::date <> x.d - 1),
  0, 'en las 10 zonas, cada día arranca en su primer instante local');

create function pg_temp.esperados() returns text language sql stable as $$
  select string_agg(d.dia::text || '=' || d.esperado, ',' order by d.dia) from public.dias_sin_cerrar() d
$$;
create function pg_temp.resumenes(dias date[]) returns text language sql stable as $$
  select string_agg(x::text || '=' || (public.caja_resumen(x)->>'esperado'), ',' order by x) from unnest(dias) x
$$;
grant execute on function pg_temp.esperados() to authenticated;
grant execute on function pg_temp.resumenes(date[]) to authenticated;

select set_config('request.jwt.claims', '', true);
delete from public.pagos; delete from public.cobros; delete from public.gastos; delete from public.retiros; delete from public.cajas;
insert into public.cobros (fecha, total) values ('2026-01-01 15:00+00', 100);
-- Argentina (UTC−3, sin cambio de horario): la medianoche del 15/06 son las 03:00 UTC.
insert into public.pagos (monto, medio, fecha) values
  (1, 'efectivo', '2026-06-15 02:59:59.999999+00'),
  (2, 'efectivo', '2026-06-15 03:00:00+00');
select pg_temp.como('a1111111-1111-4111-8111-111111111111');
set local role authenticated;
select is(pg_temp.resumenes(array['2026-06-14', '2026-06-15']::date[]), '2026-06-14=1,2026-06-15=2', 'caja_resumen: un pago a cada lado de medianoche');
select is(pg_temp.esperados(), '2026-06-14=1,2026-06-15=2', 'dias_sin_cerrar: un pago a cada lado de medianoche');
reset role;

-- Santiago: el 05/04/2026 las 00:00 vuelven a las 23:00 del 04/04 (esa hora se repite);
-- el 06/09/2026 las 00:00 saltan a la 01:00 (esa hora no existe).
select set_config('request.jwt.claims', '', true);
delete from public.pagos;
update public.gimnasio set zona_horaria = 'America/Santiago';
insert into public.pagos (monto, medio, fecha) values
  (5,   'efectivo', '2026-04-05 02:30:00+00'),          -- 23:30 del 04/04, primera pasada
  (10,  'efectivo', '2026-04-05 03:30:00+00'),          -- 23:30 del 04/04, segunda pasada
  (20,  'efectivo', '2026-04-05 03:59:59.999999+00'),   -- último instante del 04/04
  (40,  'efectivo', '2026-04-05 04:00:00+00'),          -- 00:00 del 05/04
  (100, 'efectivo', '2026-09-06 03:59:59.999999+00'),   -- último instante del 05/09
  (200, 'efectivo', '2026-09-06 04:00:00+00'),          -- 01:00 del 06/09, su primer instante
  (400, 'efectivo', '2026-09-07 02:59:59.999999+00'),   -- último instante del 06/09
  (800, 'efectivo', '2026-09-07 03:00:00+00');          -- 00:00 del 07/09
select pg_temp.como('a1111111-1111-4111-8111-111111111111');
set local role authenticated;
select is(pg_temp.resumenes(array['2026-04-04', '2026-04-05', '2026-09-05', '2026-09-06', '2026-09-07']::date[]),
  '2026-04-04=35,2026-04-05=40,2026-09-05=100,2026-09-06=600,2026-09-07=800', 'caja_resumen: cambio de horario en Santiago');
select is(pg_temp.esperados(),
  '2026-04-04=35,2026-04-05=40,2026-09-05=100,2026-09-06=600,2026-09-07=800', 'dias_sin_cerrar: cambio de horario en Santiago');
reset role;

-- ── 16) Día cerrado sin abrir, sin efectivo y reabierto ────────────────────
select set_config('request.jwt.claims', '', true);
insert into public.cajas (dia, fondo, cerrada_en, esperado, contado) values (public.hoy_gimnasio() - 2, 1500, now(), 1500, 1500);
select pg_temp.como('a1111111-1111-4111-8111-111111111111');
set local role authenticated;
select is((select count(*)::int from public.dias_sin_cerrar() d where d.dia = public.hoy_gimnasio() - 2), 0, 'cerrado sin abrir, no figura como pendiente');
select lives_ok($$ select public.reabrir_caja(public.hoy_gimnasio() - 2, 'Revisar el cierre') $$, 'se reabre el día sin apertura ni efectivo');
select is((select d.abierta from public.dias_sin_cerrar() d where d.dia = public.hoy_gimnasio() - 2), false, 'reabierto sin apertura: figura con abierta = false');
select is((select d.esperado from public.dias_sin_cerrar() d where d.dia = public.hoy_gimnasio() - 2), 1500, 'reabierto sin efectivo: el esperado es el fondo');
select lives_ok($$ select public.cerrar_caja(public.hoy_gimnasio() - 2, 1500, null) $$, 'se vuelve a cerrar');
select is((select count(*)::int from public.dias_sin_cerrar() d where d.dia = public.hoy_gimnasio() - 2), 0, 'cerrado de nuevo, deja de figurar');
reset role;

select * from finish();
rollback;
