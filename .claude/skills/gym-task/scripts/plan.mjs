#!/usr/bin/env node
// Plan de una tarea de /gym-task: .gym/<GA-XX>/plan.md (no se commitea).
//   node plan.mjs <GA-XX> validate | summary | next | approve
//   node plan.mjs <GA-XX> status <P#> <pendiente|en_curso|hecha|bloqueada> [--modelo haiku] [--nota "..."]
//   node plan.mjs <GA-XX> log <P#> <haiku|sonnet|opus> <PASA|FALLA> <segundos>
//   node plan.mjs <GA-XX> ladder                    resumen de la escalera (para el PR)
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [id, cmd, ...args] = process.argv.slice(2);
if (!/^GA-\d+$/.test(id ?? '')) fail('Uso: node plan.mjs <GA-XX> <comando> ...');
const DIR = join(process.cwd(), '.gym', id);
const PLAN = join(DIR, 'plan.md');
const LOG = join(DIR, 'ladder.log');
if (!existsSync(PLAN)) fail(`No existe ${PLAN}. Escribilo con el formato de references/plan.md.`);

const ROLES = ['db', 'back', 'front', 'tests', 'docs'];
const ESTADOS = ['pendiente', 'en_curso', 'hecha', 'bloqueada'];
const GATES = ['lint', 'format', 'types', 'unit', 'build', 'db', 'e2e', 'rapido', 'all'];
const OBLIGATORIAS = ['Objetivo', 'Fuera de alcance', 'Cambios en la base', 'Dirección visual', 'Pasos', 'Decisiones', 'Revisiones', 'QA manual'];

function fail(m) {
  console.error('✗ ' + m);
  process.exit(1);
}

const src = readFileSync(PLAN, 'utf8');
const front = Object.fromEntries([...(src.match(/^---\n([\s\S]*?)\n---/)?.[1] ?? '').matchAll(/^(\w+): ?(.*)$/gm)].map((m) => [m[1], m[2].trim()]));
const pasos = [...src.matchAll(/^### ([PF]\d+) [—-] (.+)\n([\s\S]*?)(?=^### |^## |(?![\s\S]))/gm)].map((m) => {
  const p = { id: m[1], titulo: m[2].trim() };
  for (const c of m[3].matchAll(/^- (\w+): ?(.*)$/gm)) p[c[1]] = c[2].trim();
  return p;
});
const lista = (s) => (s ?? '').split(/[,\s]+/).filter((x) => x && x !== '—' && x !== '-');

function validar() {
  const e = [];
  const w = [];
  if (front.tarea !== id) e.push(`frontmatter: tarea tiene que ser ${id}`);
  if (!['construccion', 'propuesta'].includes(front.modo)) e.push('frontmatter: modo = construccion | propuesta');
  if (!/^(feat|fix|chore|docs|refactor|test)\/GA-\d+-[a-z0-9-]+$/.test(front.branch ?? '')) e.push('frontmatter: branch = <tipo>/GA-XX-slug');
  for (const s of OBLIGATORIAS) if (!new RegExp(`^## ${s}\\b`, 'm').test(src)) e.push(`falta la sección "## ${s}"`);
  if (!pasos.length) e.push('no hay pasos (### P1 — título)');
  const ids = new Set(pasos.map((p) => p.id));
  for (const p of pasos) {
    for (const c of ['rol', 'archivos', 'criterio', 'tests', 'gate', 'estado']) if (!p[c]) e.push(`${p.id}: falta ${c}`);
    if (p.rol && !ROLES.includes(p.rol)) e.push(`${p.id}: rol "${p.rol}" (${ROLES.join('|')})`);
    if (p.estado && !ESTADOS.includes(p.estado)) e.push(`${p.id}: estado "${p.estado}"`);
    for (const g of lista(p.gate)) if (!GATES.includes(g)) e.push(`${p.id}: gate "${g}" (${GATES.join('|')})`);
    for (const d of lista(p.depende)) if (!ids.has(d)) e.push(`${p.id}: depende de ${d}, que no existe`);
    if (lista(p.archivos).length > 6) w.push(`${p.id}: toca más de 6 archivos; ¿se puede partir para que Haiku lo resuelva?`);
    if (/^(ok|funciona|anda)/i.test(p.criterio ?? '')) w.push(`${p.id}: el criterio no es verificable`);
  }
  return { e, w };
}

function siguientes() {
  const hecha = new Set(pasos.filter((p) => p.estado === 'hecha').map((p) => p.id));
  const bloq = new Set(pasos.filter((p) => p.estado === 'bloqueada').map((p) => p.id));
  const ocupados = new Set(pasos.filter((p) => p.estado === 'en_curso').flatMap((p) => lista(p.archivos)));
  const lanzar = [];
  const esperan = [];
  const trabadas = [];
  for (const p of pasos.filter((x) => x.estado === 'pendiente')) {
    const deps = lista(p.depende);
    if (deps.some((d) => bloq.has(d))) trabadas.push(p);
    else if (!deps.every((d) => hecha.has(d))) esperan.push(p);
    else if (lista(p.archivos).some((a) => ocupados.has(a))) esperan.push(p);
    else {
      lanzar.push(p);
      lista(p.archivos).forEach((a) => ocupados.add(a));
    }
  }
  return { lanzar, esperan, trabadas };
}

const linea = (p) => `${p.id} [${p.rol}] ${p.titulo} · gate: ${p.gate} · archivos: ${p.archivos}`;

function escribirPaso(pid, cambios) {
  let out = src;
  const re = new RegExp(`(^### ${pid} [—-] .+\\n)([\\s\\S]*?)(?=^### |^## |(?![\\s\\S]))`, 'm');
  const m = out.match(re);
  if (!m) fail(`No existe el paso ${pid}`);
  let cuerpo = m[2];
  for (const [k, v] of Object.entries(cambios)) {
    const campo = new RegExp(`^- ${k}:.*$`, 'm');
    cuerpo = campo.test(cuerpo) ? cuerpo.replace(campo, `- ${k}: ${v}`) : cuerpo.replace(/\n*$/, `\n- ${k}: ${v}\n\n`);
  }
  out = out.replace(re, m[1] + cuerpo);
  writeFileSync(PLAN, out);
}

const opt = (k) => {
  const i = args.indexOf(`--${k}`);
  return i >= 0 ? args[i + 1] : undefined;
};

switch (cmd) {
  case 'validate': {
    const { e, w } = validar();
    w.forEach((x) => console.log('⚠ ' + x));
    if (e.length) fail('Plan inválido:\n' + e.join('\n'));
    console.log(`VÁLIDO · ${pasos.length} pasos`);
    break;
  }
  case 'approve': {
    const { e } = validar();
    if (e.length) fail('No se aprueba un plan inválido. Corré validate.');
    writeFileSync(PLAN, src.replace(/^estado_plan: .*$/m, 'estado_plan: aprobado'));
    console.log('Plan aprobado');
    break;
  }
  case 'summary': {
    console.log(`${front.tarea} · ${front.titulo ?? ''} · modo ${front.modo} · ${front.estado_plan} · branch ${front.branch}`);
    pasos.forEach((p) => console.log(`  ${p.estado.padEnd(10)} ${linea(p)}${p.depende && p.depende !== '—' ? ` · depende: ${p.depende}` : ''}`));
    break;
  }
  case 'next': {
    if (front.estado_plan !== 'aprobado') fail('El plan no está aprobado.');
    const { lanzar, esperan, trabadas } = siguientes();
    console.log('LANZAR AHORA (en paralelo):');
    lanzar.forEach((p) => console.log('  ' + linea(p)));
    if (esperan.length) console.log('ESPERAN:\n' + esperan.map((p) => '  ' + p.id + ' ' + p.titulo).join('\n'));
    if (trabadas.length) console.log('TRABADAS por un paso bloqueado:\n' + trabadas.map((p) => '  ' + p.id).join('\n'));
    if (!lanzar.length && !esperan.length) console.log('  (nada pendiente)');
    break;
  }
  case 'status': {
    const [pid, estado] = args;
    if (!ESTADOS.includes(estado)) fail(`Estado inválido: ${estado}`);
    const c = { estado };
    if (opt('modelo')) c.modelo = opt('modelo');
    if (opt('nota')) c.nota = opt('nota');
    escribirPaso(pid, c);
    console.log(`${pid} → ${estado}`);
    break;
  }
  case 'log': {
    const [pid, modelo, res, seg] = args;
    if (!['haiku', 'sonnet', 'opus'].includes(modelo) || !['PASA', 'FALLA'].includes(res)) fail('log <P#> <haiku|sonnet|opus> <PASA|FALLA> <segundos>');
    appendFileSync(LOG, `${pid} | ${modelo} | ${res} | ${seg}s\n`);
    console.log(`registrado: ${pid} ${modelo} ${res}`);
    break;
  }
  case 'ladder': {
    const l = existsSync(LOG) ? readFileSync(LOG, 'utf8').trim().split('\n').filter(Boolean) : [];
    const pasa = {};
    for (const x of l) {
      const [pid, m, r] = x.split(' | ');
      if (r === 'PASA') pasa[pid] = m;
    }
    const por = { haiku: 0, sonnet: 0, opus: 0 };
    Object.values(pasa).forEach((m) => por[m]++);
    console.log(`Escalera: ${l.length} intentos · pasaron en haiku ${por.haiku}, sonnet ${por.sonnet}, opus ${por.opus}`);
    const bloq = pasos.filter((p) => p.estado === 'bloqueada');
    if (bloq.length) console.log('Bloqueados: ' + bloq.map((p) => `${p.id} (${p.nota ?? 'sin nota'})`).join(', '));
    break;
  }
  default:
    fail('Comandos: validate · summary · next · approve · status · log · ladder');
}
