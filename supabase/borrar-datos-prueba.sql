-- Borra TODO lo que cargó supabase/datos-prueba.sql (y nada más).
-- Alumnos de prueba: DNI 99000001 … 99000040 · Ingresos "no registrado" de prueba: DNI de 7 cifras que empieza con 0
-- Rutinas de prueba: id 'a0000000-…'
delete from public.ingresos       where dni ~ '^990000(0[1-9]|[1-3][0-9]|40)$' or dni ~ '^0[0-9]{6}$';
delete from public.entrenamientos where dni ~ '^990000(0[1-9]|[1-3][0-9]|40)$';
delete from public.pagos          where dni ~ '^990000(0[1-9]|[1-3][0-9]|40)$';
delete from public.alumnos        where dni ~ '^990000(0[1-9]|[1-3][0-9]|40)$';
delete from public.rutinas        where id::text like 'a0000000-%';
