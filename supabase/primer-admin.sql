-- Habilita a un usuario de Supabase para entrar al panel de GymAccess.
-- 1) Crealo en Authentication → Users → Add user (email + contraseña, con "Auto Confirm User").
-- 2) Cambiá el email y el nombre de abajo y corré esto en el SQL Editor.
-- Rol: 'administrador' (ve todo, incluido el dinero). Los entrenadores (rol 'personal') los crea después el administrador
-- desde la app: Configuración → Entrenadores.
insert into public.personal (usuario_id, nombre, rol)
select id, 'Maximiliano', 'administrador'
from auth.users
where email = 'msanchez.destang@gmail.com'
on conflict (usuario_id) do update set rol = excluded.rol, nombre = excluded.nombre;
