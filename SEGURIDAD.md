# Seguridad de GymAccess

Cambios de la auditoría de seguridad (OWASP Top 10) de noviembre de 2026 y **pasos manuales** para publicarlos.
Branch: `seguridad/auditoria-owasp`.

## Qué cambió

| #   | Problema                                                                                                                                                                                   | Riesgo            | Arreglo                                                                                                                                                                                                                                                                                                                   |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | El alumno entraba **solo con su DNI**: cualquiera con un DNI leía datos de salud y podía borrar rutinas, cambiar ajustes o cargar entrenamientos falsos                                    | Crítico (A01/A07) | DNI **+ PIN de 6 números** (bcrypt) → token de sesión al azar de 90 días (en la base solo queda el sha256). Bloqueo de 15 min tras 5 errores por DNI y freno global si hay más de 300 errores en 10 min (después endurecido: ver «PIN masivo y freno contra fuerza bruta»). Todas las funciones `alumno_*` piden el token |
| 2   | Las cuentas del personal se creaban con el **registro público** y se "habilitaban" aunque ya existieran → alguien podía registrar antes el email de un entrenador y quedarse con su acceso | Alto (A07)        | Nueva función de servidor `api/personal.ts` (clave secreta, verifica que quien pide sea admin) que **solo crea emails nuevos**. Se borró `habilitar_personal`. El registro público tiene que quedar **apagado**                                                                                                           |
| 3   | La puerta era **pública**: cualquiera podía probar DNIs, ver nombres y vencimientos y anotar ingresos falsos                                                                               | Alto (A01/A04)    | `puerta_ingreso` exige una **cuenta de puerta** (tabla `puertas`) o del personal, con un tope de 60 ingresos por minuto por cuenta                                                                                                                                                                                        |
| 4   | Cualquiera podía llenar la base de entrenamientos y gastar el tope del asistente de todos                                                                                                  | Alto (A04)        | Tope de 10 entrenamientos por día por alumno. `asistente_consumir` pide el token del alumno                                                                                                                                                                                                                               |
| 5   | Un entrenador podía cobrar $1 y renovar un plan anual                                                                                                                                      | Medio (A04)       | Un entrenador puede hacer como mucho un 30 % de descuento. El admin cobra cualquier monto, pero nunca más de 3 veces el precio                                                                                                                                                                                            |
| 6   | Sin encabezados de seguridad                                                                                                                                                               | Medio (A05)       | `vercel.json`: CSP, `frame-ancestors 'none'`, HSTS, `nosniff`, Referrer-Policy y Permissions-Policy                                                                                                                                                                                                                       |
| 7   | Contraseñas del personal de 6 caracteres                                                                                                                                                   | Medio (A07)       | Mínimo 6 caracteres (decisión posterior a la auditoría). Se rechazan las fáciles de adivinar (repeticiones, escaleras y palabras comunes); se valida en el servidor y la pantalla propone una contraseña al azar                                                                                                          |
| 8   | Las funciones y tablas nuevas quedaban abiertas por defecto                                                                                                                                | Medio (A05)       | `alter default privileges` + `revoke truncate`                                                                                                                                                                                                                                                                            |
| 9   | `.env.example` tenía claves reales                                                                                                                                                         | Bajo              | Ahora tiene valores de ejemplo                                                                                                                                                                                                                                                                                            |
| 10  | La sesión del personal quedaba abierta en la PC de la puerta                                                                                                                               | Bajo              | Cuenta propia para la puerta, creada desde Configuración                                                                                                                                                                                                                                                                  |
| 11  | Prompt injection con títulos escritos por el alumno                                                                                                                                        | Bajo              | En `api/asistente.ts` esos textos se limpian (una línea, sin comillas ni símbolos, cortos)                                                                                                                                                                                                                                |
| 12  | No había registro de cambios                                                                                                                                                               | Bajo (A09)        | Tabla `auditoria` con disparadores en alumnos, rutinas, pagos, planes, personal y puertas (solo la lee el admin; nadie la edita)                                                                                                                                                                                          |

## Pasos para publicar (en este orden)

> ⚠️ Los alumnos van a tener que **activar su cuenta** con el código de recepción y crear su PIN. Antes de publicar, recepción
> tiene que estar lista para generar los códigos (ficha del alumno → «Acceso a la app», o Alumnos → Credenciales).

1. **Supabase → Authentication → Sign In / Providers → Email**:
   - apagar **"Allow new users to sign up"**;
   - poner la contraseña mínima en **6** caracteres;
   - activar la protección de contraseñas filtradas si el plan la incluye.
2. **Supabase → Authentication → Multi-Factor**: activar TOTP y configurarlo en la cuenta del administrador (recomendado).
3. **Vercel → Settings → Environment Variables**: agregar `SUPABASE_SERVICE_ROLE_KEY` (clave secreta, **sin** prefijo `VITE_`) en Production y Preview.
4. Correr **`supabase/schema.sql`** entero en el SQL Editor. Se puede volver a correr sin perder datos.
5. Hacer el deploy de la branch en Vercel.
6. En la app: **Configuración → Pantallas de la puerta → Nueva pantalla de puerta**. En el monitor de la entrada, entrar a `/acceso` con esa cuenta (va directo a `/puerta`).
7. Correr `node scripts/verificar-seguridad.mjs`: tiene que decir **Todo OK** (también verifica que el registro público esté apagado).

## Activación de la cuenta y freno contra fuerza bruta (B5)

**El PIN lo crea el alumno, no el personal.** Al dar de alta no se crea ningún PIN. Recepción genera un **código de activación**
(8 números, un solo uso, vence a los 7 días) y se lo da al alumno. En la app, el alumno toca «Registrarse», pone su DNI,
escribe el código y elige su PIN de 6 números (dos veces). Desde ahí entra siempre con DNI + PIN. El personal nunca ve el PIN.

- Por qué un código y no «el primero que entra con el DNI crea el PIN»: el DNI no es secreto (facturas, planillas, fotos). Sin el
  código, cualquiera que conozca un DNI podría activar la cuenta antes que el socio.
- Códigos de a uno (ficha del alumno) o por lotes (Alumnos → Credenciales de la app), entregados en papel o por WhatsApp.
- Si el socio se olvida el PIN (en la app: «Olvidé mi contraseña»), el administrador le **reinicia el acceso** desde la ficha
  (`alumno_reiniciar_acceso`): se borra el PIN, se cierran sus sesiones y se genera un código nuevo. La cuenta vuelve a «sin
  activar» hasta que el socio use el código y cree otro PIN. Queda en la auditoría (`REINICIO_ACCESO`).
- En el lote (modo `todos`) el código nuevo no borra nada: el PIN de siempre sigue andando hasta que el socio use el código.
- PIN fácil (`pin_debil`): se rechazan todos iguales (111111), escaleras (123456, 654321, también dando la vuelta) y los últimos 6
  números del DNI. La app lo avisa antes y la base lo vuelve a controlar.
- Cada código aguanta **5 intentos fallidos**: al quinto se borra y hay que pedir otro. Las respuestas de `alumno_activar` no
  dicen si el DNI existe, si el código venció o si ya se usó (siempre «codigo»), y tardan lo mismo. Los fallos suman al mismo freno
  global que `alumno_ingresar`.
- Los PINs que se hayan generado con la versión anterior (personal genera el PIN) siguen sirviendo para entrar.

**Quién puede qué**

- Generar un código o un lote, y reemplazar un código **sin usar**: administrador y entrenadores con el permiso de altas
  (`puede_dar_altas()`).
- Darle un código a alguien que **ya activó** su cuenta: solo el administrador. En la ficha es «Olvidó su PIN» (reinicia el
  acceso); en el lote exige escribir la cantidad de alumnos.
- Desbloquear a un alumno (`alumno_desbloquear`): quien puede dar altas. Queda en la auditoría (`DESBLOQUEO`).
- Un entrenador sin el permiso de altas no genera códigos.

**Dónde viven el código y el PIN**

- En la base quedan solo los bcrypt (`alumno_activacion.codigo_hash`, `alumno_acceso.pin_hash`). La auditoría guarda
  `NUEVO_CODIGO` con `{masivo, reemplazo}` y `ACTIVACION`, nunca el código ni el PIN.
- En la pantalla de recepción, el código solo vive en la memoria del componente: no va a `localStorage`, `sessionStorage`, la
  dirección, el estado del router ni la consola. Se borra al salir.
- Mientras haya códigos sin entregar, el menú, «Cerrar sesión», «volver» y el alta piden confirmar; también el cierre o recarga de
  la pestaña y el «atrás» del navegador. Si se pierden, se reemplazan con el filtro «Código sin usar» (modo `sin_uso`).
- Un lote cuya respuesta se perdió queda marcado «hay que regenerar»: puede que la base haya guardado los códigos. Se recupera con
  `sin_uso`, que no toca a quien ya activó.

**WhatsApp (decisión D12, revisada)**

- «Enviar» abre `wa.me/<número>?text=…` con el mensaje ya escrito; solo falta enviarlo. El código viaja en la dirección, así que
  **queda en el historial del navegador** de la PC de recepción (y en el chat de WhatsApp). El riesgo es menor que con el PIN:
  sirve una sola vez, vence a los 7 días y el socio lo usa enseguida. El mensaje no lleva el DNI.
- Ya no se copia nada al portapapeles.

**Hoja impresa**

- El QR es uno solo para todos y lleva a la raíz de la app; nunca el DNI ni el código. El código va escrito en texto.
- Guardar como PDF deja los códigos en un archivo de la computadora: borrarlo después. Una hoja olvidada en el mostrador sirve
  hasta que el socio active su cuenta o venza el código.

**Freno contra fuerza bruta (decisión D11)**

- Global: 60 fallos entre todos en 10 minutos activan el freno. Cuenta solo fallos: los ingresos correctos no lo disparan. Techo de 8.640 intentos por día. Con el freno activo, cada DNI existente **sin fallos en su ventana de 24 h conserva un solo intento**: si acierta entra; si falla responde «ocupado» y ya no tiene más hasta que el freno baje. Un DNI inexistente o con fallos recientes responde «ocupado» sin mirar el PIN (gasta un bcrypt para no delatar si existe). Todo fallo, también con el freno activo, sigue sumando.
- Por DNI, con ventana de 24 horas desde el primer fallo: cada 5 fallos seguidos, 15 minutos; desde el fallo 10, 1 hora por cada fallo; desde el 15, 24 horas (unos 15 intentos por día). Un ingreso correcto reinicia todo. Un DNI bloqueado no suma fallos.
- Riesgo de que caiga alguna cuenta (PIN de 6 números, 10⁻⁶ por intento): antes ≈ 4,2 % por día (≈ 73 % en 30 días); ahora ≈ 0,45 % con 300 socios con PIN y ≈ 0,86 % con 800.
- **Costos aceptados:** (1) quien sepa el DNI de un socio puede dejarlo afuera hasta 24 horas; recepción lo destraba con «Desbloquear» (ficha del alumno). (2) **El freno dura lo que el atacante quiera**: con unos 6 pedidos por minuto contra DNI inexistentes lo mantiene indefinidamente. Mitigación: los socios que no tuvieron fallos recientes y aciertan el PIN a la primera siguen entrando; quien ya falló (o se equivoca) ve «ocupado» y reintenta cuando baje. Seguimiento: límite por IP (GA-75). Ajustar `c_global` en `alumno_ingresar` si hace falta.
- **Lanzamiento:** entregar los códigos por turnos o por clase, no a todo el padrón en el mismo minuto. Con un 10 % de errores de tipeo, 300 socios en una hora dan unos 5 fallos cada 10 minutos, lejos de 60.
- Seguimientos: límite por IP y PIN de 8 dígitos (GA-75). GA-74 (activar con un código de un solo uso) quedó hecho; falta que el
  socio pueda cambiar su PIN desde la app estando adentro.
- Consulta de control: `select date_trunc('day', fecha), despues->>'reemplazo', count(*) from auditoria where operacion = 'NUEVO_CODIGO' group by 1, 2` (un pico de `reemplazo = true` es una alarma) y `acceso_fallos` por hora (picos = ataque o «ocupado»).

## Pendientes y decisiones para revisar

- **Tope de descuento del entrenador (70 %)**: es una regla de negocio; se cambia en `registrar_cobro` (`schema.sql`).
- **Duración de la sesión del alumno (90 días)** y bloqueo progresivo por DNI y freno global (ver «PIN masivo y freno contra fuerza bruta»): en `alumno_ingresar`.
- La **CSP** permite `'unsafe-inline'` en estilos porque React usa atributos `style`. Los scripts no tienen excepciones.
