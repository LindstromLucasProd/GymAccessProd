#!/usr/bin/env node
// Backlog de GymAccess. Fuente de verdad: docs/backlog.md. El Excel (docs/backlog.xlsx) se regenera desde acá.
//
//   node scripts/backlog.mjs list [--estado X] [--prioridad P0]   tabla corta
//   node scripts/backlog.mjs listas                               tareas que se pueden tomar ya (dependencias hechas)
//   node scripts/backlog.mjs show GA-03                           una tarea completa
//   node scripts/backlog.mjs set GA-03 estado="En curso" branch=feat/GA-03-pagos
//   node scripts/backlog.mjs add --titulo "..." --tipo Feature --area Cobros --prioridad P2 --esfuerzo M \
//        --decision No --depende GA-17 --alcance "..." --aceptacion "..." --notas "..."
//   node scripts/backlog.mjs check                                valida el archivo
//   node scripts/backlog.mjs excel                                regenera docs/backlog.xlsx
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const MD = join(ROOT, 'docs/backlog.md');
const XLSX = join(ROOT, 'docs/backlog.xlsx');

export const ENUM = {
  tipo: ['Bug', 'Mejora', 'Feature', 'Investigación', 'Diseño', 'Deuda'],
  prioridad: ['P0', 'P1', 'P2', 'P3'],
  esfuerzo: ['S', 'M', 'L', 'XL'],
  decision: ['No', 'Sí'],
  estado: ['Pendiente', 'En definición', 'Lista para hacer', 'En curso', 'En revisión', 'Hecha', 'Descartada'],
};
const CAMPOS = ['tipo', 'area', 'prioridad', 'esfuerzo', 'decision', 'depende', 'estado', 'responsable', 'branch', 'pr'];
const TEXTOS = [
  ['alcance', 'Alcance'],
  ['aceptacion', 'Aceptación'],
  ['notas', 'Notas técnicas'],
];

// ── Parseo ───────────────────────────────────────────────────────────────────
export function parse(src) {
  const [cabecera, ...bloques] = src.split(/^## /m);
  const tareas = bloques.map((b) => {
    const [titulo, ...lineas] = b.split('\n');
    const m = titulo.match(/^(GA-\d+) · (.+)$/);
    if (!m) throw new Error(`Título inválido: "## ${titulo}" (formato: "## GA-01 · Título")`);
    const t = { id: m[1], titulo: m[2].trim() };
    for (const l of lineas) {
      const c = l.match(/^- (\w+): ?(.*)$/);
      if (c && CAMPOS.includes(c[1])) t[c[1]] = c[2].trim();
      for (const [k, label] of TEXTOS) {
        const x = l.match(new RegExp(`^\\*\\*${label}:\\*\\* ?(.*)$`));
        if (x) t[k] = x[1].trim();
      }
    }
    return t;
  });
  return { cabecera, tareas };
}

export function render({ cabecera, tareas }) {
  const bloque = (t) =>
    [
      `## ${t.id} · ${t.titulo}`,
      '',
      ...CAMPOS.map((c) => `- ${c}: ${t[c] ?? ''}`.trimEnd()),
      '',
      ...TEXTOS.flatMap(([k, label]) => [`**${label}:** ${t[k] ?? ''}`.trimEnd(), '']),
    ].join('\n');
  return cabecera.trimEnd() + '\n\n' + tareas.map(bloque).join('\n').trimEnd() + '\n';
}

export function validar(tareas) {
  const err = [];
  const ids = new Set();
  for (const t of tareas) {
    if (ids.has(t.id)) err.push(`${t.id}: ID repetido`);
    ids.add(t.id);
    for (const [c, vals] of Object.entries(ENUM))
      if (!vals.includes(t[c])) err.push(`${t.id}: ${c} "${t[c] ?? ''}" no es uno de ${vals.join(' | ')}`);
    for (const k of ['alcance', 'aceptacion']) if (!t[k]) err.push(`${t.id}: falta ${k}`);
  }
  for (const t of tareas) for (const d of deps(t)) if (!ids.has(d)) err.push(`${t.id}: depende de ${d}, que no existe`);
  return err;
}

const deps = (t) => (t.depende ?? '').split(/[,\s]+/).filter(Boolean);
const PRIO = (t) => ENUM.prioridad.indexOf(t.prioridad) * 10 + ENUM.esfuerzo.indexOf(t.esfuerzo);

export function listas(tareas) {
  const hecha = new Set(tareas.filter((t) => t.estado === 'Hecha').map((t) => t.id));
  return tareas
    .filter((t) => ['Pendiente', 'En definición', 'Lista para hacer'].includes(t.estado))
    .filter((t) => deps(t).every((d) => hecha.has(d)))
    .sort((a, b) => PRIO(a) - PRIO(b));
}

// ── Excel ────────────────────────────────────────────────────────────────────
async function excel(tareas) {
  const { default: ExcelJS } = await import('exceljs');
  const wb = new ExcelJS.Workbook();
  wb.creator = 'GymAccess';
  wb.calcProperties.fullCalcOnLoad = true;
  const font = { name: 'Arial', size: 10 };
  const fill = (argb) => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } });

  const ws = wb.addWorksheet('Backlog', { views: [{ state: 'frozen', xSplit: 2, ySplit: 1 }] });
  const cols = [
    ['ID', 'id', 8],
    ['Título', 'titulo', 38],
    ['Alcance', 'alcance', 60],
    ['Área', 'area', 14],
    ['Tipo', 'tipo', 13],
    ['Prioridad', 'prioridad', 10],
    ['Esfuerzo', 'esfuerzo', 10],
    ['¿Requiere decisión?', 'decision', 16],
    ['Depende de', 'depende', 12],
    ['Criterio de aceptación', 'aceptacion', 55],
    ['Notas técnicas', 'notas', 55],
    ['Estado', 'estado', 15],
    ['Responsable', 'responsable', 14],
    ['Branch', 'branch', 26],
    ['PR', 'pr', 26],
  ];
  ws.columns = cols.map(([header, key, width]) => ({ header, key, width }));
  ws.getRow(1).eachCell((c) => {
    c.font = { ...font, bold: true, color: { argb: 'FFFFFFFF' } };
    c.fill = fill('FF1F2937');
    c.alignment = { vertical: 'middle', wrapText: true };
  });
  const prColor = { P0: 'FFFECACA', P1: 'FFFED7AA', P2: 'FFFEF3C7', P3: 'FFE5E7EB' };
  for (const t of tareas) {
    const row = ws.addRow(Object.fromEntries(cols.map(([, k]) => [k, t[k] ?? ''])));
    row.eachCell({ includeEmpty: true }, (c) => {
      c.font = font;
      c.alignment = { vertical: 'top', wrapText: true };
    });
    row.getCell(1).font = { ...font, bold: true };
    if (prColor[t.prioridad]) row.getCell(6).fill = fill(prColor[t.prioridad]);
  }
  ws.autoFilter = { from: 'A1', to: `O${tareas.length + 1}` };

  const rs = wb.addWorksheet('Resumen');
  rs.columns = [{ width: 30 }, { width: 10 }, { width: 4 }, { width: 22 }, { width: 10 }];
  const put = (a, v, bold) => Object.assign(rs.getCell(a), { value: v, font: { ...font, bold: !!bold } });
  put('A1', 'Por prioridad', true);
  put('B1', 'Tareas', true);
  ENUM.prioridad.forEach((p, i) => {
    put(`A${i + 2}`, p);
    put(`B${i + 2}`, { formula: `COUNTIF(Backlog!$F$2:$F$500,A${i + 2})` });
  });
  put('A6', 'Total', true);
  put('B6', { formula: 'SUM(B2:B5)' }, true);
  put('D1', 'Por estado', true);
  put('E1', 'Tareas', true);
  ENUM.estado.forEach((s, i) => {
    put(`D${i + 2}`, s);
    put(`E${i + 2}`, { formula: `COUNTIF(Backlog!$L$2:$L$500,D${i + 2})` });
  });
  put('A9', 'Puntos de esfuerzo abiertos', true);
  put('B9', {
    formula:
      'SUMPRODUCT((Backlog!$L$2:$L$500<>"Hecha")*(Backlog!$L$2:$L$500<>"Descartada")*((Backlog!$G$2:$G$500="S")*1+(Backlog!$G$2:$G$500="M")*3+(Backlog!$G$2:$G$500="L")*5+(Backlog!$G$2:$G$500="XL")*8))',
  });
  put('A10', 'Escala S=1, M=3, L=5, XL=8 (supuesta, ajustable)');

  const lg = wb.addWorksheet('Leyenda');
  lg.columns = [{ width: 22 }, { width: 100 }];
  [
    ['Fuente', 'Este Excel se genera desde docs/backlog.md (node scripts/backlog.mjs excel). Los cambios se hacen en el .md.'],
    ['P0', 'Urgente: bug del uso diario o requisito para salir al mercado.'],
    ['P1', 'Alto valor y poco esfuerzo: lo próximo.'],
    ['P2', 'Importante, pero necesita definición o es grande.'],
    ['P3', 'Exploratorio.'],
    ['Esfuerzo', 'S ≈ medio día · M ≈ 1-3 días · L ≈ 1 semana · XL > 1 semana (hay que partirla).'],
    ['¿Requiere decisión?', 'Sí = antes de codear: propuesta, mockups o reunión (modo propuesta de /gym-task).'],
    ['Estado', ENUM.estado.join(' → ')],
  ].forEach(([a, b], i) => {
    Object.assign(lg.getCell(`A${i + 1}`), { value: a, font: { ...font, bold: true } });
    Object.assign(lg.getCell(`B${i + 1}`), { value: b, font, alignment: { wrapText: true } });
  });
  await wb.xlsx.writeFile(XLSX);
}

// ── CLI ──────────────────────────────────────────────────────────────────────
const opts = (args) => {
  const o = {};
  for (let i = 0; i < args.length; i++) if (args[i].startsWith('--')) o[args[i].slice(2)] = args[++i];
  return o;
};
const fila = (t) =>
  `${t.id.padEnd(6)} ${t.prioridad} ${t.esfuerzo.padEnd(2)} ${(t.estado ?? '').padEnd(16)} ${t.decision === 'Sí' ? 'decisión ' : '         '} ${t.titulo}`;

async function main() {
  const [cmd = 'list', ...args] = process.argv.slice(2);
  const doc = parse(readFileSync(MD, 'utf8'));
  const guardar = () => {
    const e = validar(doc.tareas);
    if (e.length) throw new Error('El backlog quedaría inválido:\n' + e.join('\n'));
    writeFileSync(MD, render(doc));
  };
  const buscar = (id) =>
    doc.tareas.find((t) => t.id === id) ??
    (() => {
      throw new Error(`No existe ${id}`);
    })();

  switch (cmd) {
    case 'list': {
      const o = opts(args);
      doc.tareas
        .filter((t) => (!o.estado || t.estado === o.estado) && (!o.prioridad || t.prioridad === o.prioridad))
        .forEach((t) => console.log(fila(t)));
      break;
    }
    case 'listas':
      listas(doc.tareas).forEach((t) => console.log(fila(t)));
      break;
    case 'show': {
      const t = buscar(args[0]);
      console.log(render({ cabecera: '', tareas: [t] }).trim());
      const bloqueantes = deps(t).filter((d) => buscar(d).estado !== 'Hecha');
      if (bloqueantes.length) console.log(`\n⚠ Depende de tareas sin terminar: ${bloqueantes.join(', ')}`);
      break;
    }
    case 'set': {
      const t = buscar(args[0]);
      for (const kv of args.slice(1)) {
        const [k, ...v] = kv.split('=');
        if (![...CAMPOS, 'titulo', ...TEXTOS.map(([x]) => x)].includes(k)) throw new Error(`Campo desconocido: ${k}`);
        t[k] = v.join('=');
      }
      guardar();
      console.log(fila(t));
      break;
    }
    case 'add': {
      const o = opts(args);
      const n = Math.max(0, ...doc.tareas.map((t) => Number(t.id.slice(3)))) + 1;
      const t = { id: `GA-${String(n).padStart(2, '0')}`, estado: 'Pendiente', decision: 'No', ...o };
      doc.tareas.push(t);
      guardar();
      console.log(fila(t));
      break;
    }
    case 'check': {
      const e = validar(doc.tareas);
      console.log(e.length ? e.join('\n') : `OK · ${doc.tareas.length} tareas`);
      process.exit(e.length ? 1 : 0);
    }
    // eslint-disable-next-line no-fallthrough
    case 'excel':
      await excel(doc.tareas);
      console.log(`docs/backlog.xlsx regenerado · ${doc.tareas.length} tareas`);
      break;
    default:
      console.log('Comandos: list · listas · show · set · add · check · excel');
      process.exit(2);
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1])
  main().catch((e) => (console.error('✗ ' + e.message), process.exit(1)));
