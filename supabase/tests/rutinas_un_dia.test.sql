-- Tests de las columnas de las rutinas de un solo día (objetivo, nivel y borrador). Corren con: supabase test db  (necesita `supabase start`).
-- Todo pasa dentro de una transacción que se deshace al final: no deja nada en la base.
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

-- Una rutina de antes (sin las columnas nuevas) sigue entrando: no es borrador y no tiene objetivo ni nivel.
insert into public.rutinas (id, titulo) values ('e1000000-0000-4000-8000-000000000001', 'Rutina de antes');
select is((select borrador from public.rutinas where id = 'e1000000-0000-4000-8000-000000000001'), false, 'una rutina nueva no es borrador por defecto');
select ok((select objetivo is null and nivel is null from public.rutinas where id = 'e1000000-0000-4000-8000-000000000001'), 'objetivo y nivel pueden quedar vacíos');

-- El asistente las guarda con objetivo, nivel y borrador, y las series con su tipo dentro de `ejercicios`.
select lives_ok(
  $$ insert into public.rutinas (id, titulo, objetivo, nivel, borrador, ejercicios) values (
       'e1000000-0000-4000-8000-000000000002', 'Pecho y hombros', 'fue', 3, true,
       '[{"id":"a","nombre":"Press de banca con barra","series":3,"reps":15,"kg":20,"superserie":true,"nota":"Bajá lento",
          "detalle":[{"reps":15,"kg":20,"tipo":"warm"},{"reps":8,"kg":60},{"reps":12,"kg":40,"tipo":"drop"}]}]'::jsonb) $$,
  'el asistente guarda una rutina con objetivo, nivel, borrador y series con tipo'
);
select is((select ejercicios #>> '{0,detalle,0,tipo}' from public.rutinas where id = 'e1000000-0000-4000-8000-000000000002'), 'warm', 'el tipo de la serie queda guardado');

-- Valores fuera de lo permitido.
select throws_ok(
  $$ insert into public.rutinas (titulo, objetivo) values ('Mal objetivo', 'volar') $$,
  '23514', NULL, 'el objetivo tiene que ser uno de los cinco'
);
select throws_ok(
  $$ insert into public.rutinas (titulo, nivel) values ('Mal nivel', 4) $$,
  '23514', NULL, 'el nivel va de 1 a 3'
);
select throws_ok(
  $$ insert into public.rutinas (titulo, borrador) values ('Sin dato', null) $$,
  '23502', NULL, 'borrador no puede quedar sin valor'
);

select * from finish();
rollback;
