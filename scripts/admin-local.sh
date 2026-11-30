#!/usr/bin/env bash
# Crea (o actualiza) un administrador en el Supabase LOCAL. Nunca toca producción.
# Uso: ADMIN_EMAIL=... ADMIN_CLAVE=... ADMIN_NOMBRE=... bash scripts/admin-local.sh
set -euo pipefail
: "${ADMIN_EMAIL:?Falta ADMIN_EMAIL}" "${ADMIN_CLAVE:?Falta ADMIN_CLAVE}"
NOMBRE="${ADMIN_NOMBRE:-Administrador}"
SRK=$(supabase status -o env 2>/dev/null | tr -d '"' | sed -n 's/^SERVICE_ROLE_KEY=//p')
[ -n "$SRK" ] || { echo "Supabase local no está corriendo (supabase start)"; exit 1; }

BODY=$(node -e 'console.log(JSON.stringify({email:process.env.ADMIN_EMAIL,password:process.env.ADMIN_CLAVE,email_confirm:true}))')
CODE=$(curl -s -o /tmp/admin-local.json -w '%{http_code}' -X POST http://127.0.0.1:54321/auth/v1/admin/users \
  -H "apikey: $SRK" -H "Authorization: Bearer $SRK" -H 'Content-Type: application/json' -d "$BODY")
if [ "$CODE" != 200 ]; then
  # Ya existía: se le actualiza la contraseña.
  ID=$(docker exec supabase_db_gymaccess psql -U postgres -tAc "select id from auth.users where email = lower('${ADMIN_EMAIL//\'/}')")
  [ -n "$ID" ] || { echo "No se pudo crear el usuario:"; cat /tmp/admin-local.json; exit 1; }
  curl -s -o /dev/null -X PUT "http://127.0.0.1:54321/auth/v1/admin/users/$ID" \
    -H "apikey: $SRK" -H "Authorization: Bearer $SRK" -H 'Content-Type: application/json' \
    -d "$(node -e 'console.log(JSON.stringify({password:process.env.ADMIN_CLAVE}))')"
fi
rm -f /tmp/admin-local.json

docker exec supabase_db_gymaccess psql -U postgres -v ON_ERROR_STOP=1 -tAc "
insert into public.personal (usuario_id, nombre, rol)
select id, '${NOMBRE//\'/}', 'administrador' from auth.users where email = lower('${ADMIN_EMAIL//\'/}')
on conflict (usuario_id) do update set rol = excluded.rol, nombre = excluded.nombre;
select 'OK: ' || nombre || ' es ' || rol from personal p join auth.users u on u.id = p.usuario_id where u.email = lower('${ADMIN_EMAIL//\'/}');"
