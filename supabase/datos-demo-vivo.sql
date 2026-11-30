-- ════════════════════════════════════════════════════════════════════════════
--  GymAccess — datos de ejemplo para los paneles EN VIVO (para mostrarle al cliente).
--  Llena: «Últimos ingresos en vivo», «Ahora en el gimnasio» / quién está entrenando y los ingresos de hoy por hora.
--  Correr en Supabase → SQL Editor (después de schema.sql).
--
--  IMPORTANTE: lo «en vivo» dura menos de 2 horas. Correrlo JUSTO ANTES de la demostración; se puede volver a
--  correr las veces que haga falta (primero borra su carga anterior).
--
--  Solo toca sus propios datos: alumnos con DNI 97000001 … 97000030 e ingresos «no registrado» 0970001 y 0970002.
--  No crea cobros, gastos ni cajas. Para borrar todo: supabase/borrar-datos-demo-vivo.sql
-- ════════════════════════════════════════════════════════════════════════════
begin;

-- 1) Limpiar la carga anterior
delete from public.ingresos       where dni between '97000001' and '97000030' or dni in ('0970001', '0970002');
delete from public.entrenamientos where dni between '97000001' and '97000030';
delete from public.alumnos        where dni between '97000001' and '97000030';

-- 2) Alumnos de ejemplo. `dias` = días de cuota que le quedan (negativo = vencida).
--    1–14 están entrenando · 15–17 ya terminaron · 18 y 19 con la cuota vencida · 20–30 vinieron más temprano.
insert into public.alumnos (dni, nombre, telefono, plan, vence, alta)
select '970000' || lpad(t.n::text, 2, '0'), t.nombre, null, t.plan,
       public.hoy_gimnasio() + t.dias, public.hoy_gimnasio() - (30 + t.n * 11)
from (values
  ( 1, 'Lucía Fernández',   'mensual',     18), ( 2, 'Martín Gómez',      'trimestral',  52),
  ( 3, 'Sofía Romero',      'mensual',      3), ( 4, 'Nicolás Herrera',   'anual',      240),
  ( 5, 'Camila Torres',     'mensual',     25), ( 6, 'Bruno Díaz',        'mensual',     11),
  ( 7, 'Valentina Ruiz',    'trimestral',  70), ( 8, 'Joaquín Molina',    'mensual',      1),
  ( 9, 'Florencia Castro',  'mensual',     22), (10, 'Tomás Acosta',      'mensual',      9),
  (11, 'Julieta Sánchez',   'anual',      180), (12, 'Facundo Ortiz',     'mensual',     14),
  (13, 'Micaela Suárez',    'mensual',     28), (14, 'Santiago Vega',     'trimestral',  40),
  (15, 'Agustina López',    'mensual',      6), (16, 'Ignacio Medina',    'mensual',     19),
  (17, 'Paula Navarro',     'mensual',     15), (18, 'Mariano Rojas',     'mensual',     -6),
  (19, 'Rocío Benítez',     'mensual',     -2), (20, 'Franco Aguirre',    'mensual',     12),
  (21, 'Antonella Ríos',    'mensual',     27), (22, 'Gonzalo Peralta',   'trimestral',  33),
  (23, 'Milagros Giménez',  'mensual',      8), (24, 'Lautaro Cabrera',   'mensual',     21),
  (25, 'Victoria Luna',     'anual',      300), (26, 'Ezequiel Paz',      'mensual',      5),
  (27, 'Josefina Bravo',    'mensual',     17), (28, 'Leandro Figueroa',  'mensual',     24),
  (29, 'Abril Domínguez',   'mensual',     30), (30, 'Ramiro Maldonado',  'trimestral',  61)
) as t(n, nombre, plan, dias);

-- 3) Entrando ahora: minutos transcurridos desde que pasó cada uno por la puerta.
insert into public.ingresos (dni, fecha, resultado)
select '970000' || lpad(t.n::text, 2, '0'), now() - make_interval(mins => t.hace), t.resultado
from (values
  ( 1,  1, 'permitido'), ( 2,  4, 'permitido'), ( 3,  7, 'permitido'), ( 4, 12, 'permitido'),
  ( 5, 16, 'permitido'), ( 6, 21, 'permitido'), ( 7, 27, 'permitido'), ( 8, 33, 'permitido'),
  ( 9, 38, 'permitido'), (10, 44, 'permitido'), (11, 51, 'permitido'), (12, 58, 'permitido'),
  (13, 66, 'permitido'), (14, 74, 'permitido'),
  (15, 95, 'permitido'), (16, 90, 'permitido'), (17, 82, 'permitido'),
  (18,  9, 'rechazado'), (19, 47, 'rechazado')
) as t(n, hace, resultado);

-- Un DNI que no está dado de alta: aparece como «no registrado».
insert into public.ingresos (dni, fecha, resultado) values
  ('0970001', now() - interval '18 minutes', 'no_registrado'),
  ('0970002', now() - interval '63 minutes', 'no_registrado');

-- 4) Los que ya terminaron de entrenar (así no figuran como presentes).
insert into public.entrenamientos (dni, titulo, fecha, series, volumen, minutos)
select '970000' || lpad(t.n::text, 2, '0'), t.titulo, now() - make_interval(mins => t.hace), t.series, t.volumen, t.minutos
from (values
  (15, 'Pecho y tríceps', 25, 18, 5400, 62),
  (16, 'Piernas',         14, 19, 9800, 70),
  (17, 'Espalda y bíceps', 6, 16, 4700, 58)
) as t(n, titulo, hace, series, volumen, minutos);

-- 5) Más temprano hoy (para el gráfico por hora): entre las 7 y hace 2 horas, con más gente en las horas pico.
--    Solo se cargan las horas que ya pasaron; si se corre muy temprano, no agrega ninguno.
insert into public.ingresos (dni, fecha, resultado)
select '970000' || lpad(t.n::text, 2, '0'), x.fecha, 'permitido'
from (values
  (20,  7,  5), (21,  7, 40), (22,  8, 10), (23,  8, 25), (24,  8, 50), (25,  9, 15), (26, 10, 30),
  (27, 12,  5), (28, 12, 35), (29, 13, 10), (30, 15, 20),
  (1, 17,  0), (2, 17, 30), (3, 18,  0), (4, 18, 20), (5, 18, 45), (6, 19,  5)
) as t(n, hora, minuto)
cross join lateral (
  select (public.hoy_gimnasio()::timestamp + make_interval(hours => t.hora, mins => t.minuto))
           at time zone 'America/Argentina/Buenos_Aires' as fecha
) x
-- Los que ya figuran entrando ahora (1 a 6) no se repiten dentro de las últimas 3 horas.
where x.fecha <= now() - case when t.n <= 6 then interval '3 hours' else interval '2 hours' end;

commit;

-- 6) Resumen
select
  public.gimnasio_actividad() as entrenando_ahora,  -- cuenta también a quien haya entrado de verdad
  (select count(*) from public.ingresos
    where (dni between '97000001' and '97000030' or dni in ('0970001', '0970002'))) as ingresos_de_ejemplo;
