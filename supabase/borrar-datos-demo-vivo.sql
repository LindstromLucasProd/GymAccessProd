-- Borra TODO lo que cargó supabase/datos-demo-vivo.sql (y nada más).
-- Alumnos de ejemplo: DNI 97000001 … 97000030 · Ingresos «no registrado» de ejemplo: 0970001 y 0970002.
begin;
delete from public.ingresos       where dni between '97000001' and '97000030' or dni in ('0970001', '0970002');
delete from public.entrenamientos where dni between '97000001' and '97000030';
delete from public.alumnos        where dni between '97000001' and '97000030';
commit;
