-- ════════════════════════════════════════════════════════════════════════════
--  GymAccess — 150 alumnos de prueba MÁS, con sus cobros, entrenamientos e ingresos.
--  Correr en Supabase → SQL Editor (después de schema.sql). Se puede volver a correr: primero borra su carga anterior.
--  Es independiente de datos-prueba.sql (los 40 alumnos de antes quedan como están).
--  Si ya cargaste datos-prueba.sql, usa sus 8 rutinas; si no, los alumnos quedan sin rutina.
--
--  Cómo identificarlos: DNI 98000001 … 98000150.
--  Para borrarlos: supabase/borrar-datos-prueba-150.sql
-- ════════════════════════════════════════════════════════════════════════════

-- 1) Limpiar una carga anterior de estos 150
delete from public.ingresos       where dni between '98000001' and '98000150';
delete from public.entrenamientos where dni between '98000001' and '98000150';
delete from public.pagos          where dni between '98000001' and '98000150';
delete from public.alumnos        where dni between '98000001' and '98000150';

-- 2) Alumnos: variedad de planes y de estados (vencidos, por vencer, al día).
insert into public.alumnos (dni, nombre, telefono, plan, vence, alta, rutina_id)
select '980' || lpad(n::text, 5, '0'),
       (array['Sofía','Martín','Julieta','Bruno','Florencia','Matías','Micaela','Gonzalo','Paula','Lautaro','Antonella','Santiago',
              'Belén','Facundo','Milagros','Ezequiel','Josefina','Ignacio','Lourdes','Franco','Victoria','Joaquín','Abril','Leandro',
              'Celeste','Maximiliano','Daniela','Emiliano','Natalia','Ramiro','Carolina','Hernán','Marina','Damián','Pilar','Sebastián',
              'Renata','Cristian','Agustín','Brenda'])[1 + (n * 7) % 40]
         || ' ' ||
       (array['García','Rodríguez','Martínez','Pérez','Romero','Díaz','Álvarez','Sánchez','Castro','Suárez','Molina','Ortiz',
              'Medina','Rojas','Vega','Ríos','Navarro','Ferreyra','Aguirre','Giménez','Cabrera','Peralta','Domínguez','Luna',
              'Figueroa','Paz','Maldonado','Bravo','Acuña','Núñez'])[1 + (n * 11) % 30],
       '11 5502-' || lpad(n::text, 4, '0'),
       p.plan,
       public.hoy_gimnasio() + case when p.plan = 'dia' then -(n % 7)
                                    else (array[22,-4,9,28,2,-12,15,30,5,-1,19,-33,12,26,7,-8,24,1,17,-20,30,3,11,-2,27,14,6,-18,21,10])[1 + n % 30] end,
       public.hoy_gimnasio() - (15 + (n * 13) % 520),
       case when n % 8 = 0 then null
            else (select (array_agg(r.id order by r.id))[1 + n % 8] from public.rutinas r where r.id::text like 'a0000000-%') end
from generate_series(1, 150) n
cross join lateral (select (array['mensual','mensual','mensual','trimestral','anual','mensual','dia','mensual','mensual','trimestral'])[1 + n % 10] as plan) p;

-- La rutina "recién asignada" dura 12 h: a la mitad se le corre la fecha para que figure como vencida (rutina no asignada).
update public.alumnos set rutina_asignada_en = now() - interval '2 days'
where dni between '98000001' and '98000150' and rutina_id is not null and right(dni, 3)::int % 2 = 0;

-- 3) Pagos de los últimos 6 meses (algo más de 1 de cada 6 con pago mixto: dos filas con el mismo `grupo`).
with base as (
  select a.dni, p.precio, a.plan,
         (array['efectivo', 'transferencia', 'mercadopago', 'efectivo', 'transferencia'])[1 + (abs(hashtext(a.dni || c::text)) % 5)] as medio,
         (((case when p.meses is null then a.vence else (a.vence - make_interval(months => p.meses * c))::date end)::timestamp
            + make_interval(hours => 9 + abs(hashtext(a.dni || c::text)) % 11, mins => abs(hashtext(c::text || a.dni)) % 60))
           at time zone 'America/Argentina/Buenos_Aires') as fecha,
         (p.meses is not null and abs(hashtext(a.dni || 'mix' || c::text)) % 6 = 0) as mixto,
         gen_random_uuid() as grupo
  from public.alumnos a
  join public.planes p on p.id = a.plan
  cross join generate_series(1, 7) c
  where a.dni between '98000001' and '98000150'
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

-- 4) Entrenamientos de las últimas 4 semanas (alrededor de la mitad de los días, para los que tienen rutina).
insert into public.entrenamientos (dni, rutina_id, titulo, fecha, series, volumen, minutos, ejercicios)
select a.dni, r.id, r.titulo,
       ((public.hoy_gimnasio() - d)::timestamp + make_interval(hours => 8 + abs(hashtext(a.dni || d::text)) % 13))
         at time zone 'America/Argentina/Buenos_Aires',
       x.series, x.volumen, 40 + abs(hashtext(a.dni || 'min' || d::text)) % 35, x.ejercicios
from public.alumnos a
join public.rutinas r on r.id = a.rutina_id
cross join generate_series(1, 28) d
cross join lateral (
  select sum((e ->> 'series')::int) as series,
         sum((e ->> 'series')::int * (e ->> 'reps')::int * round((e ->> 'kg')::numeric * (1 - 0.15 * d / 28.0) / 2.5) * 2.5) as volumen,
         jsonb_agg(jsonb_build_object(
           'nombre', e ->> 'nombre',
           'series', (select jsonb_agg(jsonb_build_array((e ->> 'reps')::int, round((e ->> 'kg')::numeric * (1 - 0.15 * d / 28.0) / 2.5) * 2.5) order by g)
                      from generate_series(1, (e ->> 'series')::int) g)
         )) as ejercicios
  from jsonb_array_elements(r.ejercicios) e
) x
where a.dni between '98000001' and '98000150'
  and abs(hashtext(a.dni || 'e' || d::text)) % 100 < 50;

-- 5) Ingresos por la puerta de los últimos 45 días: más gente de lunes a viernes y en horas pico.
--    Si ese día la cuota estaba vencida, el ingreso queda como rechazado.
insert into public.ingresos (dni, fecha, resultado)
select a.dni,
       ((public.hoy_gimnasio() - d)::timestamp
          + make_interval(hours => (array[7,7,8,8,8,9,9,10,11,12,12,13,13,14,15,16,17,17,18,18,18,19,19,19,20,20,21,21,22])[1 + abs(hashtext(a.dni || 'h' || d::text)) % 29],
                          mins  => abs(hashtext(a.dni || 'm' || d::text)) % 60))
         at time zone 'America/Argentina/Buenos_Aires',
       case when a.vence >= public.hoy_gimnasio() - d then 'permitido' else 'rechazado' end
from public.alumnos a
cross join generate_series(0, 44) d
where a.dni between '98000001' and '98000150'
  and abs(hashtext(a.dni || 'i' || d::text)) % 100 <
      case extract(dow from (public.hoy_gimnasio() - d)) when 0 then 15 when 6 then 35 else 62 end
  and ((public.hoy_gimnasio() - d)::timestamp
         + make_interval(hours => (array[7,7,8,8,8,9,9,10,11,12,12,13,13,14,15,16,17,17,18,18,18,19,19,19,20,20,21,21,22])[1 + abs(hashtext(a.dni || 'h' || d::text)) % 29],
                          mins  => abs(hashtext(a.dni || 'm' || d::text)) % 60))
        at time zone 'America/Argentina/Buenos_Aires' <= now();

-- 6) Resumen
select
  (select count(*) from public.alumnos        where dni between '98000001' and '98000150') as alumnos,
  (select count(*) from public.pagos          where dni between '98000001' and '98000150') as pagos,
  (select count(*) from public.entrenamientos where dni between '98000001' and '98000150') as entrenamientos,
  (select count(*) from public.ingresos       where dni between '98000001' and '98000150') as ingresos;
