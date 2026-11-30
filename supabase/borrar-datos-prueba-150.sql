-- Borra TODO lo que cargó supabase/datos-prueba-150.sql (y nada más). Alumnos de prueba: DNI 98000001 … 98000150
delete from public.ingresos       where dni between '98000001' and '98000150';
delete from public.entrenamientos where dni between '98000001' and '98000150';
delete from public.pagos          where dni between '98000001' and '98000150';
delete from public.alumnos        where dni between '98000001' and '98000150';
