# Checklist de seguridad de GymAccess

Basada en la auditoría OWASP Top 10 de noviembre de 2026 (`SEGURIDAD.md`). El revisor de seguridad la recorre entera sobre el diff y el código que el diff toca. Cada punto que no se cumple es un hallazgo.

## Base de datos (Supabase)
- [ ] Toda tabla nueva tiene `enable row level security` y políticas por operación. Ninguna política `using (true)` para datos privados.
- [ ] Funciones `security definer`: `set search_path = public`, chequean el rol adentro (`es_personal()`, `es_admin()`, sesión de alumno o de puerta) y validan cada parámetro (largo, formato, rango).
- [ ] Permisos: `revoke execute ... from public` y `grant` explícito al rol mínimo. `anon` no ejecuta nada nuevo salvo que el criterio lo exija y esté justificado.
- [ ] El alumno nunca se identifica solo con el DNI: siempre con su sesión (token) validada en la base.
- [ ] Montos y fechas de cobros se validan en la base (topes, descuentos máximos), no solo en la pantalla.
- [ ] Cambios sobre alumnos, pagos, planes, rutinas, personal o puertas quedan en la tabla `auditoria` si existe.
- [ ] Los límites de uso (intentos, cantidad por minuto o por día) se mantienen o se agregan para todo lo que un usuario puede repetir.
- [ ] El cambio en `schema.sql` es idempotente y no pierde datos al correrse dos veces.

## Servidor (`api/*.ts`)
- [ ] Verifica la sesión y el rol de quien llama antes de hacer nada (JWT del personal o token del alumno).
- [ ] Valida todo el body (tipos, largos, formatos) y responde errores genéricos, sin stack ni mensajes de Postgres.
- [ ] La clave secreta de Supabase y las de terceros salen de `process.env` sin prefijo `VITE_` y no se loguean.
- [ ] Textos del usuario que entran a un prompt de IA se limpian (prompt injection) y tienen tope de largo.

## Cliente (`src/`)
- [ ] Ningún secreto ni clave privada en `src/` o en variables `VITE_*`.
- [ ] Sin `dangerouslySetInnerHTML`, `eval` ni URLs armadas con input del usuario sin validar (redirects abiertos).
- [ ] Las pantallas de admin o entrenador chequean el rol (`AdminOnly`, `role`), pero la autorización real está en la base.
- [ ] Nada sensible en `localStorage` salvo el token de sesión del alumno.

## Configuración y dependencias
- [ ] `vercel.json`: la CSP y los encabezados de seguridad siguen cubriendo lo nuevo (dominios externos agregados a la CSP solo si hacen falta).
- [ ] `pnpm audit --prod --audit-level=high` sin vulnerabilidades altas o críticas nuevas.
- [ ] Ningún `.env*` con valores reales commiteado (`git diff origin/main...HEAD --name-only | grep -i env`).
- [ ] Integraciones de pago o facturación (Mercado Pago, ARCA): webhooks con firma verificada, idempotencia, credenciales solo de prueba en local, nunca datos de tarjeta en la app.

## Cómo reportar
Formato de hallazgos de `references/agentes.md`. Para cada hallazgo de la base, sumá la consulta o el test pgTAP que lo demuestra.
