-- Tests de la base con pgTAP. Corren con: supabase test db  (necesita `supabase start`).
-- Todo pasa dentro de una transacción que se deshace al final: no deja nada en la base.
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

-- 1) Ninguna tabla pública queda sin RLS.
select is(
  (select coalesce(string_agg(tablename, ', '), '') from pg_tables where schemaname = 'public' and not rowsecurity),
  '',
  'todas las tablas de public tienen RLS habilitado'
);

-- Cuenta filas visibles para el rol actual; sin permiso de lectura cuenta 0.
create function public._test_visibles(t text) returns integer language plpgsql as $$
declare n integer;
begin
  execute format('select count(*) from public.%I', t) into n;
  return n;
exception when insufficient_privilege then
  return 0;
end $$;
grant execute on function public._test_visibles(text) to anon;

-- 2) La clave pública (anon) no lee datos privados (hay datos de prueba cargados por el seed).
set local role anon;
select is(public._test_visibles('alumnos'), 0, 'anon no lee alumnos');
select is(public._test_visibles('pagos'), 0, 'anon no lee pagos');
select is(public._test_visibles('personal'), 0, 'anon no lee personal');
select is(public._test_visibles('entrenamientos'), 0, 'anon no lee entrenamientos');

-- 3) anon no puede tocar el dinero ni dar altas.
select throws_ok(
  $$ select public.alta_alumno('99999998', 'X', '', 'mensual', 'efectivo') $$,
  '42501', null, 'anon no puede dar de alta alumnos'
);
select throws_ok(
  $$ select public.registrar_cobro('99999998', 'mensual', 'efectivo', 1) $$,
  '42501', null, 'anon no puede registrar cobros'
);
reset role;

-- 4) Reglas de negocio: vencimientos en meses de calendario.
select is(
  public.proximo_vencimiento('2099-01-31'::date, 'mensual', 31),
  '2099-02-28'::date,
  'si el mes siguiente no tiene el día 31, vence el último día'
);
select is(
  public.proximo_vencimiento('2099-01-05'::date, 'trimestral', 5),
  '2099-04-05'::date,
  'el plan trimestral suma 3 meses de calendario'
);

select * from finish();
rollback;
