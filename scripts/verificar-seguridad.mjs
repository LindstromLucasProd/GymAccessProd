// Verifica que la clave pública (anon) NO pueda leer datos privados, tocar el dinero ni entrar como un alumno con su DNI.
// Uso:  node scripts/verificar-seguridad.mjs
// Lee VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY de .env.local. No escribe nada en la base
// (solo un intento fallido de ingreso con un DNI inexistente, que suma 1 al contador de fallos).
import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';

const env = Object.fromEntries(
  readFileSync('.env.local', 'utf8')
    .split(/\r?\n/)
    .filter((l) => l.includes('=') && !l.trim().startsWith('#'))
    .map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()]),
);
const sb = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY, { auth: { persistSession: false } });

let fails = 0;
const check = (ok, msg) => {
  console.log(`${ok ? '✓' : '✗'} ${msg}`);
  if (!ok) fails++;
};

const TABLAS = [
  'alumnos',
  'pagos',
  'ingresos',
  'entrenamientos',
  'rutinas',
  'plan_semanal',
  'planes',
  'personal',
  'rutinas_alumno',
  'alumno_ajustes',
  'inicio_personalizado',
  'asistente_uso',
  'puertas',
  'alumno_acceso',
  'alumno_activacion',
  'alumno_sesiones',
  'acceso_fallos',
  'auditoria',
  'productos',
  'cobros',
  'cobro_items',
  'gastos',
  'retiros',
  'cajas',
  'movimientos_stock',
];
for (const t of TABLAS) {
  const { data, error } = await sb.from(t).select('*').limit(1);
  check(Boolean(error) || (data ?? []).length === 0, `la clave pública no lee la tabla ${t}`);
}

const planes = await sb.rpc('listar_planes');
check(Boolean(planes.error) || (planes.data ?? []).length === 0, 'la clave pública no ve planes ni precios');

for (const [fn, args] of [
  ['alta_alumno', { p_dni: '99999998', p_nombre: 'X', p_telefono: '', p_plan: 'mensual', p_medio: 'efectivo' }],
  ['registrar_cobro', { p_dni: '99999998', p_plan: 'mensual', p_medio: 'efectivo', p_monto: 1 }],
  ['anotar_pagos', { p_dni: '99999998', p_plan: 'mensual', p_medio: 'efectivo', p_monto: 1, p_medio2: null, p_monto2: null }],
  ['habilitar_personal', { p_email: 'x@y.z', p_nombre: 'X', p_puede_alta: true }],
  ['personal_actualizar', { p_usuario: '00000000-0000-0000-0000-000000000000', p_puede_alta: true }],
  ['personal_quitar', { p_usuario: '00000000-0000-0000-0000-000000000000' }],
  ['puerta_quitar', { p_usuario: '00000000-0000-0000-0000-000000000000' }],
  ['puede_dar_altas', {}],
  ['gimnasio_quienes', {}],
  ['gimnasio_activos', {}],
  // La puerta ya no es pública: necesita la cuenta de la puerta o del personal.
  ['puerta_ingreso', { p_dni: '99999999' }],
  // Códigos de activación y sesiones: solo el personal genera códigos; las funciones internas no se llaman de afuera.
  ['alumno_generar_codigo', { p_dni: '99999999' }],
  ['alumno_reiniciar_acceso', { p_dni: '99999999' }],
  ['alumno_generar_codigos', { p_dnis: ['99999999'], p_modo: 'nuevos' }],
  ['codigo_al_azar', {}],
  ['alumno_dni', { p_token: 'x' }],
  ['alumno_dni_o_error', { p_token: 'x' }],
  // Las versiones viejas (con DNI) ya no existen.
  ['alumno_datos', { p_dni: '99999999' }],
  ['alumno_guardar_ajustes', { p_dni: '99999999', p_ajustes: {} }],
  // Las del alumno con un token inventado fallan.
  ['alumno_guardar_ajustes', { p_token: 'f'.repeat(64), p_ajustes: { unidad: 'kg' } }],
  ['alumno_guardar_entrenamiento', { p_token: 'f'.repeat(64), p_entrenamiento: { titulo: 'x', ejercicios: [] } }],
]) {
  const { error } = await sb.rpc(fn, args);
  check(Boolean(error), `la clave pública no puede ejecutar ${fn}(${Object.keys(args).join(', ')})`);
}

const st = await sb.rpc('alumno_datos', { p_token: 'f'.repeat(64) });
check(!st.error && st.data === null, 'alumno_datos con un token inventado devuelve vacío');

const ing = await sb.rpc('alumno_ingresar', { p_dni: '99999999', p_pin: '000000' });
check(!ing.error && ing.data?.ok === false && !ing.data?.token, 'un DNI inexistente no entra (y no dice si existe)');

const act = await sb.rpc('alumno_activar', { p_dni: '99999999', p_codigo: '12345678', p_pin: '482913' });
check(
  !act.error && act.data?.ok === false && !act.data?.token,
  'un código inventado no activa ninguna cuenta (y no dice si el DNI existe)',
);

const asis = await sb.rpc('asistente_consumir', { p_token: 'f'.repeat(64) });
check(!asis.error && asis.data?.ok === false, 'el tope del asistente no se gasta sin una sesión de alumno');

// Registro público de cuentas: tiene que estar apagado (Authentication → Sign In / Providers → Email).
const signup = await sb.auth.signUp({ email: `verificacion-${Date.now()}@example.com`, password: 'Una-clave-de-prueba-larga-123' });
check(Boolean(signup.error) && /not allowed|disabled/i.test(signup.error.message), 'el registro público de cuentas está apagado');

console.log(fails ? `\n${fails} verificación(es) fallaron` : '\nTodo OK');
process.exit(fails ? 1 : 0);
