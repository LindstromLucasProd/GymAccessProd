-- ════════════════════════════════════════════════════════════════════════════
--  GymAccess — datos de prueba: 40 alumnos, 8 rutinas, 6 meses de cobros,
--  45 días de ingresos por la puerta y 4 semanas de entrenamientos.
--  Correr en Supabase → SQL Editor (después de schema.sql).
--  Se puede volver a correr: primero borra los datos de prueba anteriores.
--  Para borrarlos: supabase/borrar-datos-prueba.sql
--
--  Todo lo de prueba se identifica fácil:
--   · Alumnos con DNI 99000001 … 99000040
--   · Ingresos "no registrado" con DNI de 7 cifras que empieza con 0 (no existe ningún DNI real así)
--   · Rutinas con id que empieza con 'a0000000-'
--   · Caja y Productos: productos 'b0000000-…', gastos 'd0000000-…', retiros 'e0000000-…', cobros sin alumno 'c0000000-…';
--     las cajas de prueba son las de los últimos 10 días sin usuario que las haya abierto o cerrado.
--  Son datos para ver las pantallas llenas (no pretenden ser contabilidad real).
-- ════════════════════════════════════════════════════════════════════════════

-- 1) Limpiar una carga anterior
delete from public.ingresos       where dni ~ '^990000(0[1-9]|[1-3][0-9]|40)$' or dni ~ '^0[0-9]{6}$';
delete from public.entrenamientos where dni ~ '^990000(0[1-9]|[1-3][0-9]|40)$';
delete from public.pagos          where dni ~ '^990000(0[1-9]|[1-3][0-9]|40)$';
delete from public.alumnos        where dni ~ '^990000(0[1-9]|[1-3][0-9]|40)$';
delete from public.rutinas        where id::text like 'a0000000-%';
-- Caja y Productos (si la tabla todavía no existe, falta correr schema.sql)
delete from public.cobros            where id::text like 'c0000000-%';
delete from public.movimientos_stock where producto_id::text like 'b0000000-%';
delete from public.productos         where id::text like 'b0000000-%';
delete from public.gastos            where id::text like 'd0000000-%';
delete from public.retiros           where id::text like 'e0000000-%';
delete from public.cajas             where dia >= public.hoy_gimnasio() - 10 and abierta_por is null and cerrada_por is null;

-- 2) Rutinas
insert into public.rutinas (id, titulo, ejercicios) values
('a0000000-0000-4000-8000-000000000001', 'Pecho y tríceps', '[
  {"id":"e1","nombre":"Press banca plano","series":4,"reps":12,"kg":30,"detalle":[{"reps":12,"kg":30},{"reps":10,"kg":35},{"reps":8,"kg":40},{"reps":6,"kg":45}],"descanso":120},
  {"id":"e2","nombre":"Press inclinado con mancuernas","series":3,"reps":12,"kg":16,"descanso":60},
  {"id":"e3","nombre":"Aperturas en máquina","series":3,"reps":15,"kg":30,"descanso":90},
  {"id":"e4","nombre":"Fondos en paralelas","series":3,"reps":10,"kg":0,"descanso":60},
  {"id":"e5","nombre":"Extensión de tríceps en polea","series":4,"reps":12,"kg":20,"descanso":90}
]'),
('a0000000-0000-4000-8000-000000000002', 'Espalda y bíceps', '[
  {"id":"e1","nombre":"Dominadas asistidas","series":4,"reps":8,"kg":20,"descanso":90},
  {"id":"e2","nombre":"Remo con barra","series":4,"reps":10,"kg":35,"descanso":90},
  {"id":"e3","nombre":"Jalón al pecho","series":3,"reps":12,"kg":40,"descanso":90},
  {"id":"e4","nombre":"Curl con barra","series":3,"reps":10,"kg":20,"descanso":90},
  {"id":"e5","nombre":"Curl martillo","series":3,"reps":12,"kg":10,"descanso":60}
]'),
('a0000000-0000-4000-8000-000000000003', 'Piernas', '[
  {"id":"e1","nombre":"Sentadilla","series":4,"reps":15,"kg":30,"detalle":[{"reps":15,"kg":30},{"reps":12,"kg":40},{"reps":10,"kg":50},{"reps":8,"kg":55}],"descanso":150},
  {"id":"e2","nombre":"Prensa 45°","series":4,"reps":12,"kg":100,"descanso":120},
  {"id":"e3","nombre":"Estocadas con mancuernas","series":3,"reps":12,"kg":12,"descanso":60},
  {"id":"e4","nombre":"Camilla de isquios","series":3,"reps":12,"kg":25,"descanso":90},
  {"id":"e5","nombre":"Gemelos en máquina","series":4,"reps":15,"kg":40,"descanso":90}
]'),
('a0000000-0000-4000-8000-000000000004', 'Hombros y core', '[
  {"id":"e1","nombre":"Press militar con mancuernas","series":4,"reps":10,"kg":14,"descanso":60},
  {"id":"e2","nombre":"Elevaciones laterales","series":3,"reps":15,"kg":6,"descanso":60},
  {"id":"e3","nombre":"Pájaros en máquina","series":3,"reps":12,"kg":25,"descanso":90},
  {"id":"e4","nombre":"Plancha (segundos)","series":3,"reps":45,"kg":0,"descanso":30},
  {"id":"e5","nombre":"Crunch en polea","series":3,"reps":15,"kg":30,"descanso":90}
]'),
('a0000000-0000-4000-8000-000000000005', 'Full body inicial', '[
  {"id":"e1","nombre":"Sentadilla goblet","series":3,"reps":12,"kg":12,"descanso":60},
  {"id":"e2","nombre":"Press banca con mancuernas","series":3,"reps":12,"kg":10,"descanso":60},
  {"id":"e3","nombre":"Remo en polea baja","series":3,"reps":12,"kg":25,"descanso":90},
  {"id":"e4","nombre":"Plancha (segundos)","series":3,"reps":30,"kg":0,"descanso":30}
]'),
('a0000000-0000-4000-8000-000000000006', 'Brazos y hombros', '[
  {"id":"e1","nombre":"Press Arnold","series":4,"reps":10,"kg":12,"descanso":60},
  {"id":"e2","nombre":"Curl alterno con mancuernas","series":3,"reps":12,"kg":10,"descanso":60},
  {"id":"e3","nombre":"Press francés","series":3,"reps":12,"kg":20,"descanso":90},
  {"id":"e4","nombre":"Elevaciones frontales","series":3,"reps":15,"kg":5,"descanso":60},
  {"id":"e5","nombre":"Curl en polea","series":3,"reps":15,"kg":15,"descanso":60},
  {"id":"e6","nombre":"Patada de tríceps","series":3,"reps":15,"kg":6,"descanso":60}
]'),
('a0000000-0000-4000-8000-000000000007', 'Glúteos y core', '[
  {"id":"e1","nombre":"Hip thrust","series":4,"reps":12,"kg":50,"descanso":90},
  {"id":"e2","nombre":"Sentadilla búlgara","series":3,"reps":10,"kg":12,"descanso":60},
  {"id":"e3","nombre":"Patada de glúteo en polea","series":3,"reps":15,"kg":15,"descanso":60},
  {"id":"e4","nombre":"Peso muerto rumano","series":3,"reps":12,"kg":35,"descanso":90},
  {"id":"e5","nombre":"Abdominales en máquina","series":3,"reps":15,"kg":25,"descanso":90},
  {"id":"e6","nombre":"Plancha lateral (segundos)","series":3,"reps":30,"kg":0,"descanso":30}
]'),
('a0000000-0000-4000-8000-000000000008', 'Funcional y cardio', '[
  {"id":"e1","nombre":"Burpees","series":4,"reps":12,"kg":0,"descanso":60},
  {"id":"e2","nombre":"Kettlebell swing","series":4,"reps":15,"kg":16,"descanso":60},
  {"id":"e3","nombre":"Saltos al cajón","series":3,"reps":12,"kg":0,"descanso":60},
  {"id":"e4","nombre":"Remo en máquina (minutos)","series":3,"reps":5,"kg":0,"descanso":60},
  {"id":"e5","nombre":"Mountain climbers","series":3,"reps":30,"kg":0,"descanso":60}
]');

-- 3) Alumnos: variedad de estados (vencidos, por vencer, al día) y de planes.
--    `dias` = días de cuota que le quedan hoy (negativo = vencida).
--    Los primeros 10 son fijos; del 11 al 40 se generan con nombres combinados.
insert into public.alumnos (dni, nombre, telefono, plan, vence, alta, rutina_id)
select dni, nombre, telefono, plan, public.hoy_gimnasio() + dias, public.hoy_gimnasio() - antiguedad, rutina::uuid
from (values
  ('99000001', 'Lucía Fernández',  '11 5501-0001', 'mensual',    18, 210, 'a0000000-0000-4000-8000-000000000001'),
  ('99000002', 'Mariano Ruiz',     '11 5501-0002', 'mensual',    -6, 400, 'a0000000-0000-4000-8000-000000000003'),
  ('99000003', 'Tomás Acosta',     '11 5501-0003', 'trimestral',  3, 150, 'a0000000-0000-4000-8000-000000000002'),
  ('99000004', 'Valentina Gómez',  '11 5501-0004', 'mensual',    25,  60, 'a0000000-0000-4000-8000-000000000004'),
  ('99000005', 'Nicolás Herrera',  '11 5501-0005', 'anual',     240, 330, 'a0000000-0000-4000-8000-000000000003'),
  ('99000006', 'Agustina López',   '11 5501-0006', 'mensual',     6,  95, 'a0000000-0000-4000-8000-000000000001'),
  ('99000007', 'Federico Ramos',   '11 5501-0007', 'mensual',   -15, 500, 'a0000000-0000-4000-8000-000000000002'),
  ('99000008', 'Camila Torres',    '11 5501-0008', 'trimestral', 70,  40, 'a0000000-0000-4000-8000-000000000005'),
  ('99000009', 'Julián Sosa',      '11 5501-0009', 'mensual',    -2, 120, null),
  ('99000010', 'Rocío Benítez',    '11 5501-0010', 'mensual',     0,  25, 'a0000000-0000-4000-8000-000000000005')
) as t(dni, nombre, telefono, plan, dias, antiguedad, rutina)
union all
select '990000' || lpad(n::text, 2, '0'),
       (array['Sofía','Martín','Julieta','Bruno','Florencia','Matías','Micaela','Gonzalo','Paula','Lautaro','Antonella','Santiago',
              'Belén','Facundo','Milagros','Ezequiel','Josefina','Ignacio','Lourdes','Franco','Victoria','Joaquín','Abril','Leandro',
              'Celeste','Maximiliano','Daniela','Emiliano','Natalia','Ramiro'])[1 + (n * 7) % 30]
         || ' ' ||
       (array['García','Rodríguez','Martínez','Pérez','Romero','Díaz','Álvarez','Sánchez','Castro','Suárez','Molina','Ortiz',
              'Medina','Rojas','Vega','Ríos','Navarro','Ferreyra','Aguirre','Giménez'])[1 + (n * 11) % 20],
       '11 5501-00' || lpad(n::text, 2, '0'),
       p.plan,
       public.hoy_gimnasio() + case when p.plan = 'dia' then -(n % 7)
                                    else (array[22,-4,9,28,2,-12,15,30,5,-1,19,-33,12,26,7,-8,24,1,17,-20,30,3,11,-2,27,14,6,-18,21,10])[1 + (n - 11) % 30] end,
       public.hoy_gimnasio() - (20 + (n * 17) % 480),
       case when n % 9 = 0 then null
            else ('a0000000-0000-4000-8000-00000000000' || (1 + n % 8)::text)::uuid end
from generate_series(11, 40) n
cross join lateral (select (array['mensual','mensual','mensual','trimestral','anual','mensual','dia','mensual'])[1 + n % 8] as plan) p;

-- 4) Pagos: la historia de cuotas de cada alumno de los últimos 6 meses (para probar el informe mensual).
--    Cada cuota dura meses de calendario (del día X al día X del mes siguiente). Algo más de 1 de cada 6 se pagó
--    con DOS medios (pago mixto): dos filas con el mismo `grupo`.
-- Con un precio en $0 o muy bajo (p. ej. un plan sin precio cargado) un pago mixto quedaba con una parte en $0 y la
-- carga fallaba: los datos de prueba usan al menos $2.000 por cuota.
with base as (
  select a.dni, greatest(p.precio, 2000) as precio, a.plan,
         (array['efectivo', 'transferencia', 'mercadopago', 'efectivo', 'transferencia'])[1 + (abs(hashtext(a.dni || c::text)) % 5)] as medio,
         (((case when p.meses is null then a.vence else (a.vence - make_interval(months => p.meses * c))::date end)::timestamp
            + make_interval(hours => 9 + abs(hashtext(a.dni || c::text)) % 11, mins => abs(hashtext(c::text || a.dni)) % 60))
           at time zone 'America/Argentina/Buenos_Aires') as fecha,
         (p.meses is not null and abs(hashtext(a.dni || 'mix' || c::text)) % 6 = 0) as mixto,
         gen_random_uuid() as grupo
  from public.alumnos a
  join public.planes p on p.id = a.plan
  cross join generate_series(1, 7) c
  where a.dni ~ '^990000(0[1-9]|[1-3][0-9]|40)$'
    and (p.meses is not null or c = 1)
),
recientes as (
  select * from base
  where fecha <= now() and fecha >= now() - interval '180 days'
),
simples as (
  insert into public.pagos (dni, monto, medio, plan, fecha)
  select dni, precio, medio, plan, fecha from recientes where not mixto
)
insert into public.pagos (dni, monto, medio, plan, fecha, grupo)
select r.dni,
       case k when 1 then (r.precio * 6 / 10 / 1000) * 1000 else r.precio - (r.precio * 6 / 10 / 1000) * 1000 end,
       case k when 1 then r.medio else case r.medio when 'efectivo' then 'transferencia' when 'transferencia' then 'mercadopago' else 'efectivo' end end,
       r.plan, r.fecha, r.grupo
from recientes r
cross join generate_series(1, 2) k
where r.mixto;

-- 5) Entrenamientos de las últimas 4 semanas (alrededor de la mitad de los días para los que tienen rutina),
--    serie por serie, con el peso subiendo de a poco.
insert into public.entrenamientos (dni, rutina_id, titulo, fecha, series, volumen, minutos, ejercicios)
select a.dni, r.id, r.titulo,
       ((public.hoy_gimnasio() - d)::timestamp + make_interval(hours => 8 + abs(hashtext(a.dni || d::text)) % 13))
         at time zone 'America/Argentina/Buenos_Aires',
       x.series, x.volumen, 40 + abs(hashtext(a.dni || 'min' || d::text)) % 35, x.ejercicios
from public.alumnos a
join public.rutinas r on r.id = a.rutina_id
cross join generate_series(1, 28) d
cross join lateral (
  -- progreso: arranca ~15 % más liviano hace 4 semanas y llega al peso de la rutina
  select sum((e ->> 'series')::int) as series,
         sum((e ->> 'series')::int * (e ->> 'reps')::int * round((e ->> 'kg')::numeric * (1 - 0.15 * d / 28.0) / 2.5) * 2.5) as volumen,
         jsonb_agg(jsonb_build_object(
           'nombre', e ->> 'nombre',
           'series', (select jsonb_agg(jsonb_build_array((e ->> 'reps')::int, round((e ->> 'kg')::numeric * (1 - 0.15 * d / 28.0) / 2.5) * 2.5) order by g)
                      from generate_series(1, (e ->> 'series')::int) g)
         )) as ejercicios
  from jsonb_array_elements(r.ejercicios) e
) x
where a.dni ~ '^990000(0[1-9]|[1-3][0-9]|40)$'
  and abs(hashtext(a.dni || 'e' || d::text)) % 100 < 50;   -- ~50 % de los días

-- 6) Ingresos por la puerta de los últimos 45 días (incluye hoy): más gente de lunes a viernes y a las horas pico
--    (7-9, 12-14 y 18-21). Si ese día la cuota estaba vencida, el ingreso queda como rechazado.
insert into public.ingresos (dni, fecha, resultado)
select a.dni,
       ((public.hoy_gimnasio() - d)::timestamp
          + make_interval(hours => (array[7,7,8,8,8,9,9,10,11,12,12,13,13,14,15,16,17,17,18,18,18,19,19,19,20,20,21,21,22])[1 + abs(hashtext(a.dni || 'h' || d::text)) % 29],
                          mins  => abs(hashtext(a.dni || 'm' || d::text)) % 60))
         at time zone 'America/Argentina/Buenos_Aires',
       case when a.vence >= public.hoy_gimnasio() - d then 'permitido' else 'rechazado' end
from public.alumnos a
cross join generate_series(0, 44) d
where a.dni ~ '^990000(0[1-9]|[1-3][0-9]|40)$'
  and abs(hashtext(a.dni || 'i' || d::text)) % 100 <
      case extract(dow from (public.hoy_gimnasio() - d)) when 0 then 15 when 6 then 35 else 62 end
  and ((public.hoy_gimnasio() - d)::timestamp
         + make_interval(hours => (array[7,7,8,8,8,9,9,10,11,12,12,13,13,14,15,16,17,17,18,18,18,19,19,19,20,20,21,21,22])[1 + abs(hashtext(a.dni || 'h' || d::text)) % 29],
                          mins  => abs(hashtext(a.dni || 'm' || d::text)) % 60))
        at time zone 'America/Argentina/Buenos_Aires' <= now();             -- nada en el futuro

-- Algunas personas con un DNI que no está dado de alta: aparecen como "no registrado".
insert into public.ingresos (dni, fecha, resultado)
select '0' || lpad((abs(hashtext('x' || d::text || k::text)) % 1000000)::text, 6, '0'),
       ((public.hoy_gimnasio() - d)::timestamp + make_interval(hours => 10 + abs(hashtext('y' || d::text || k::text)) % 11, mins => abs(hashtext('z' || d::text || k::text)) % 60))
         at time zone 'America/Argentina/Buenos_Aires',
       'no_registrado'
from generate_series(0, 44) d
cross join generate_series(1, 2) k
where abs(hashtext('n' || d::text || k::text)) % 100 < 35
  and ((public.hoy_gimnasio() - d)::timestamp + make_interval(hours => 10 + abs(hashtext('y' || d::text || k::text)) % 11, mins => abs(hashtext('z' || d::text || k::text)) % 60))
        at time zone 'America/Argentina/Buenos_Aires' <= now();

-- 6b) Caja y Productos: productos con stock, deudas abiertas, ventas, gastos, un retiro y cierres de caja.
insert into public.productos (id, nombre, precio, stock, stock_minimo, activo) values
  ('b0000000-0000-4000-8000-000000000001', 'Agua 500 ml',             1500, 24, 12, true),
  ('b0000000-0000-4000-8000-000000000002', 'Bebida isotónica 500 ml', 2500,  6,  8, true),
  ('b0000000-0000-4000-8000-000000000003', 'Proteína whey 1 kg',     45000,  2,  2, true),
  ('b0000000-0000-4000-8000-000000000004', 'Barra proteica',          2000,  0,  6, true),
  ('b0000000-0000-4000-8000-000000000005', 'Toalla de mano',          9000,  5,  2, true),
  ('b0000000-0000-4000-8000-000000000006', 'Candado para locker',     6000,  3,  2, true),
  ('b0000000-0000-4000-8000-000000000007', 'Shaker 600 ml',           7500,  4,  2, false);
insert into public.movimientos_stock (producto_id, fecha, tipo, cantidad, motivo)
select id, now() - interval '20 days', 'alta', stock + 6, 'Stock inicial' from public.productos where id::text like 'b0000000-%' and stock > 0;

-- Deudas: cuotas que se pagaron en parte (una cuota vencida sin pagar NO es deuda).
with d (n, dni, dias, pagado) as (values
  (1, '99000005', 34, 12000), (2, '99000012', 19, 0), (3, '99000020', 9, 22000), (4, '99000031', 2, 10000)
), c as (
  insert into public.cobros (dni, fecha, total)
  select d.dni, now() - make_interval(days => d.dias), (select greatest(precio, 2000) from public.planes where id = 'mensual')
  from d returning id, dni, total
)
, i as (
  insert into public.cobro_items (cobro_id, tipo, plan, descripcion, precio_lista, precio)
  select c.id, 'cuota', 'mensual', 'Mensual', c.total, c.total from c returning cobro_id
)
insert into public.pagos (dni, monto, medio, plan, fecha, cobro_id)
select c.dni, d.pagado, 'efectivo', 'mensual', now() - make_interval(days => d.dias), c.id
from c join d on d.dni = c.dni where d.pagado > 0;

-- Ventas sin alumno de hoy y de ayer.
insert into public.cobros (id, dni, fecha, total) values
  ('c0000000-0000-4000-8000-000000000001', null, now() - interval '2 hours', 5000),
  ('c0000000-0000-4000-8000-000000000002', null, now() - interval '1 day', 3000);
insert into public.cobro_items (cobro_id, tipo, producto_id, descripcion, cantidad, precio_lista, precio) values
  ('c0000000-0000-4000-8000-000000000001', 'producto', 'b0000000-0000-4000-8000-000000000002', 'Bebida isotónica 500 ml', 2, 2500, 2500),
  ('c0000000-0000-4000-8000-000000000002', 'producto', 'b0000000-0000-4000-8000-000000000001', 'Agua 500 ml', 2, 1500, 1500);
insert into public.pagos (dni, monto, medio, plan, fecha, cobro_id) values
  (null, 5000, 'efectivo', null, now() - interval '2 hours', 'c0000000-0000-4000-8000-000000000001'),
  (null, 3000, 'efectivo', null, now() - interval '1 day', 'c0000000-0000-4000-8000-000000000002');
insert into public.movimientos_stock (producto_id, fecha, tipo, cantidad, cobro_id) values
  ('b0000000-0000-4000-8000-000000000002', now() - interval '2 hours', 'venta', -2, 'c0000000-0000-4000-8000-000000000001'),
  ('b0000000-0000-4000-8000-000000000001', now() - interval '1 day', 'venta', -2, 'c0000000-0000-4000-8000-000000000002');

-- Gastos del último mes y un retiro.
insert into public.gastos (id, fecha, descripcion, categoria, medio, monto) values
  ('d0000000-0000-4000-8000-000000000001', public.hoy_gimnasio(),      'Artículos de limpieza',        'Mantenimiento',       'efectivo',      8000),
  ('d0000000-0000-4000-8000-000000000002', public.hoy_gimnasio() - 2,  'Espejo roto (sala de pesas)',  'Mantenimiento',       'transferencia', 26000),
  ('d0000000-0000-4000-8000-000000000003', public.hoy_gimnasio() - 3,  'Reposición de agua y bebidas', 'Compra de productos', 'efectivo',      37000),
  ('d0000000-0000-4000-8000-000000000004', public.hoy_gimnasio() - 7,  'Internet',                     'Servicios',           'mercadopago',   22000),
  ('d0000000-0000-4000-8000-000000000005', public.hoy_gimnasio() - 9,  'Luz',                          'Servicios',           'transferencia', 58000),
  ('d0000000-0000-4000-8000-000000000006', public.hoy_gimnasio() - 15, 'Cartel de horarios',           'Otros',               'mercadopago',   12000),
  ('d0000000-0000-4000-8000-000000000007', public.hoy_gimnasio() - 19, 'Alquiler',                     'Alquiler',            'transferencia', 400000);
insert into public.retiros (id, fecha, monto, motivo, quien) values
  ('e0000000-0000-4000-8000-000000000001', now() - interval '6 days', 50000, 'Depósito en el banco', 'Administrador');

-- Cajas: hoy abierta con fondo; ayer quedó sin cerrar; los días anteriores cerrados (uno con faltante y uno con sobrante).
insert into public.cajas (dia, fondo, abierta_en) values (public.hoy_gimnasio(), 20000, now() - interval '3 hours')
on conflict (dia) do nothing;
insert into public.cajas (dia, fondo, abierta_en) values (public.hoy_gimnasio() - 1, 20000, now() - interval '1 day 3 hours')
on conflict (dia) do nothing;
insert into public.cajas (dia, fondo, abierta_en, cerrada_en, esperado, contado, observacion)
select public.hoy_gimnasio() - k, 20000, now() - make_interval(days => k), now() - make_interval(days => k) + interval '13 hours',
       e, e + case k when 3 then -1000 when 4 then 500 else 0 end,
       case k when 3 then 'Faltó un vuelto de la mañana' when 4 then 'Un alumno dejó el cambio' end
from generate_series(2, 6) k
cross join lateral (select 60000 + (abs(hashtext('caja' || k::text)) % 60) * 1000 as e) x
on conflict (dia) do nothing;

-- 7) Resumen
select
  (select count(*) from public.alumnos        where dni ~ '^990000(0[1-9]|[1-3][0-9]|40)$') as alumnos,
  (select count(*) from public.rutinas        where id::text like 'a0000000-%')            as rutinas,
  (select count(*) from public.pagos          where dni ~ '^990000(0[1-9]|[1-3][0-9]|40)$') as pagos,
  (select count(*) from public.entrenamientos where dni ~ '^990000(0[1-9]|[1-3][0-9]|40)$') as entrenamientos,
  (select count(*) from public.ingresos       where dni ~ '^990000(0[1-9]|[1-3][0-9]|40)$' or dni ~ '^0[0-9]{6}$') as ingresos;
