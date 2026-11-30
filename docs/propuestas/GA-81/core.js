/* GA-81 · Lógica compartida de los mockups. Es una maqueta de lib/entreno/* (grupos, sesion, carga, maximos, discos, aviso). */

// ——— Íconos (trazo 2, mismo set) ———
const P = {
  back: '<path d="M15 5l-7 7 7 7"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="18" r="1"/>',
  calc: '<rect x="5" y="3" width="14" height="18" rx="3"/><path d="M8.5 7.5h7M8.5 12h.01M12 12h.01M15.5 12h.01M8.5 16h.01M12 16h.01M15.5 16h.01"/>',
  undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 010 12h-3"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  note: '<path d="M5 4h10l4 4v12H5z"/><path d="M15 4v4h4M8.5 13h7M8.5 16.5h4.5"/>',
  dots: '<circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  skip: '<path d="M6 5l8 7-8 7z"/><path d="M18 5v14"/>',
  bell: '<path d="M6 16V11a6 6 0 0112 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 004 0"/>',
  link: '<path d="M10 14a4 4 0 005.66 0l3-3a4 4 0 00-5.66-5.66l-1 1"/><path d="M14 10a4 4 0 00-5.66 0l-3 3a4 4 0 005.66 5.66l1-1"/>',
  chevR: '<path d="M9 5l7 7-7 7"/>',
  timer: '<circle cx="12" cy="13.5" r="7.5"/><path d="M12 9.5v4l2.5 2M9.5 3h5"/>',
  chevD: '<path d="M5 9l7 7 7-7"/>',
  chevU: '<path d="M5 15l7-7 7 7"/>',
  grip: '<circle cx="9" cy="6" r="1.3"/><circle cx="15" cy="6" r="1.3"/><circle cx="9" cy="12" r="1.3"/><circle cx="15" cy="12" r="1.3"/><circle cx="9" cy="18" r="1.3"/><circle cx="15" cy="18" r="1.3"/>',
  user: '<circle cx="12" cy="8" r="3.5"/><path d="M5 20c1-4 4-6 7-6s6 2 7 6"/>',
  users:
    '<circle cx="9" cy="8" r="3"/><path d="M3 19c.8-3.4 3.2-5 6-5s5.2 1.6 6 5"/><path d="M16 5.2a3 3 0 010 5.6M18 14.4c1.6.7 2.6 2.2 3 4.6"/>',
  trash: '<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13"/>',
  fire: '<path d="M12 21c-3.6 0-6-2.4-6-5.6 0-3.2 2.4-4.8 3.4-8.4 1.6 1.4 2.4 2.8 2.6 4.4 1-1 1.6-2.2 1.6-3.6 2.4 2 4.4 4.6 4.4 7.6 0 3.2-2.4 5.6-6 5.6z"/>',
  trend: '<path d="M4 17l5-5 4 3 7-8"/><path d="M15 7h5v5"/>',
  // Modos de carga
  barra: '<path d="M2 12h20"/><rect x="5" y="7" width="2.6" height="10" rx="1"/><rect x="16.4" y="7" width="2.6" height="10" rx="1"/>',
  par: '<path d="M4.5 8.5h5M4.5 15.5h5"/><path d="M3 6.5v4M11 6.5v4M3 13.5v4M11 13.5v4"/><path d="M14.5 12h6M14 9.5v5M21 9.5v5"/>',
  una: '<path d="M7 12h10"/><path d="M5 8.5v7M8 8v8M16 8v8M19 8.5v7"/>',
  maquina: '<rect x="5" y="3.5" width="6" height="17" rx="1.5"/><path d="M5 8h6M5 12.5h6M5 17h6M11 6h6.5l1 2.5M18.5 8.5V20"/>',
  corporal: '<circle cx="12" cy="5" r="2.2"/><path d="M5 9.5h14M12 9.5v5M12 14.5l-3 6M12 14.5l3 6"/>',
};
export const ic = (n, s = 22) =>
  `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n]}</svg>`;

// ——— Formato ———
export const fmt = (n) => {
  const r = Math.round(n * 100) / 100;
  return (Number.isInteger(r) ? String(r) : String(r).replace(/0+$/, '')).replace('.', ',');
};
export const reloj = (ms) => {
  const t = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};
export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// ——— Discos (lib/entreno/discos) ———
export const DISCOS = [25, 20, 15, 10, 5, 2.5, 1.25];
export const BARRAS = [0, 15, 20, 25];
export const nombreBarra = (b) => (b === 0 ? 'Hueca' : `${b} kg`);
const COLOR = {
  25: 'var(--d25)',
  20: 'var(--d20)',
  15: 'var(--d15)',
  10: 'var(--d10)',
  5: 'var(--d5)',
  2.5: 'var(--d2)',
  1.25: 'var(--d1)',
};
/** Discos por lado (de mayor a menor) y lo que no se puede cargar. */
export function cargar(total, barra) {
  let lado = (total - barra) / 2;
  if (lado < -1e-9) return { lado: [], resto: lado, corto: true };
  const out = [];
  for (const d of DISCOS)
    while (lado >= d - 1e-9) {
      out.push(d);
      lado -= d;
    }
  return { lado: out, resto: Math.round(lado * 1000) / 1000, corto: false };
}
/** Peso cargable más cercano (saltos de 2,5 kg con discos de 1,25). */
export const redondear = (kg, barra = 20) => Math.max(barra, barra + Math.round((kg - barra) / 2.5) * 2.5);

const ALTO = { 25: 100, 20: 100, 15: 92, 10: 82, 5: 60, 2.5: 46, 1.25: 38 };
const ANCHO = { 25: 20, 20: 17, 15: 15, 10: 12, 5: 9, 2.5: 7, 1.25: 6 };
/** Gráfico de la barra con los discos a cada lado. */
export function barbellSVG(total, barra) {
  const { lado } = cargar(total, barra);
  const W = 380,
    H = 132,
    cy = H / 2;
  const collar = 124; // topes interiores; los discos van desde el tope hacia afuera
  let x = W - collar + 9;
  const lados = lado.map((d) => {
    const w = ANCHO[d],
      h = ALTO[d] * 1.12;
    const r = `<rect x="${x}" y="${cy - h / 2}" width="${w}" height="${h}" rx="3" fill="${COLOR[d]}" ${d === 2.5 ? 'stroke="var(--tx3)" stroke-width="1.2"' : d === 5 ? 'stroke="rgba(0,0,0,.18)" stroke-width="1"' : ''}/>`;
    x += w + 1.5;
    return r;
  });
  const der = lados.join('');
  const izq = `<g transform="translate(${W},0) scale(-1,1)">${der}</g>`;
  const barColor = barra === 0 ? 'var(--s3)' : 'var(--bar)';
  return `<svg class="barbell" viewBox="0 0 ${W} ${H}" role="img" aria-label="${fmt(total)} kg en barra ${nombreBarra(barra)}: por lado ${lado.map(fmt).join(' + ') || 'sin discos'}">
    <rect x="18" y="${cy - 3.5}" width="${W - 36}" height="7" rx="3.5" fill="${barColor}"/>
    <rect x="${collar - 8}" y="${cy - 11}" width="7" height="22" rx="2" fill="${barColor}"/>
    <rect x="${W - collar + 1}" y="${cy - 11}" width="7" height="22" rx="2" fill="${barColor}"/>
    ${der}${izq}
  </svg>`;
}
export const plateChips = (lado) =>
  lado.length
    ? lado
        .map(
          (d) =>
            `<span class="plate-chip"><i style="background:${COLOR[d]}${d === 2.5 ? ';box-shadow:inset 0 0 0 1.5px var(--tx3)' : ''}"></i>${fmt(d)}</span>`,
        )
        .join('')
    : '<span class="note">Sin discos: solo la barra.</span>';

// ——— Máximos (lib/entreno/maximos) ———
export const epley = (kg, reps) => (reps <= 1 ? kg : kg * (1 + reps / 30));
export const MAXIMOS = {
  banca: { nombre: 'Press de banca', kg: 100, de: 'probado', fecha: '12/11', hist: [86, 88, 90, 92.5, 95, 95, 97.5, 100] },
  sentadilla: {
    nombre: 'Sentadilla',
    kg: 140,
    de: 'estimado',
    fecha: '20/11',
    con: '125 × 4',
    hist: [115, 120, 122.5, 127.5, 130, 135, 137.5, 140],
  },
  peso_muerto: {
    nombre: 'Peso muerto',
    kg: 172.5,
    de: 'estimado',
    fecha: '22/11',
    con: '160 × 3',
    hist: [150, 155, 157.5, 160, 165, 167.5, 170, 172.5],
  },
  press_militar: { nombre: 'Press militar', kg: 62.5, de: 'probado', fecha: '05/11', hist: [52.5, 55, 55, 57.5, 60, 60, 62.5, 62.5] },
  dominadas: {
    nombre: 'Dominadas',
    lastre: 25,
    reps: 12,
    de: 'estimado',
    fecha: '19/11',
    con: 'PC 80 + 20 × 5',
    hist: [12.5, 15, 17.5, 17.5, 20, 22.5, 25, 25],
  },
};

// ——— Modos de carga (lib/entreno/carga) ———
export const MODOS = {
  barra: { label: 'Barra', corto: 'Barra' },
  par: { label: '2 mancuernas', corto: 'Por mancuerna' },
  una: { label: '1 mancuerna', corto: '1 mancuerna' },
  maquina: { label: 'Máquina o polea', corto: 'Máquina' },
  corporal: { label: 'Peso corporal', corto: 'Lastre' },
};
export const PC = 80;
/** Texto de la carga: «2 × 22,5 · 45 total», «Por brazo», «PC + 10». */
export function textoCarga(kg, e) {
  if (e.carga === 'par') return `2 × ${fmt(kg)} kg · ${fmt(kg * 2)} total`;
  if (e.carga === 'una') return `1 mancuerna · por brazo`;
  if (e.carga === 'corporal') return kg ? `Tu peso + ${fmt(kg)} kg de lastre` : 'Tu peso, sin lastre';
  if (e.carga === 'barra') return `Barra de ${e.barra} kg · ${fmt((kg - e.barra) / 2)} por lado`;
  return 'Lo que marca la máquina';
}

// ——— Rutina de ejemplo ———
export const RUTINA = [
  {
    id: 'banca',
    name: 'Press de banca con barra',
    carga: 'barra',
    barra: 20,
    presc: 'pct',
    max: 'banca',
    rest: 180,
    notaProfe: 'Pausa de 1 s en el pecho en las de 1 y 2 reps.',
    series: [
      { r: 5, p: 50 },
      { r: 5, p: 55 },
      { r: 4, p: 65 },
      { r: 3, p: 75 },
      { r: 2, p: 80 },
      { r: 1, p: 85 },
      { r: 0, p: 70, f: true },
    ],
  },
  {
    id: 'inc',
    name: 'Press inclinado con mancuernas',
    carga: 'par',
    presc: 'aa',
    rest: 0,
    superset: true,
    series: [{ r: 10 }, { r: 10 }, { r: 10 }],
    ultima: [22.5, 22.5, 20],
  },
  {
    id: 'remo',
    name: 'Remo a un brazo',
    carga: 'una',
    presc: 'aa',
    rest: 90,
    series: [{ r: 12 }, { r: 12 }, { r: 12 }],
    ultima: [24, 24, 24],
    notaMia: 'Banco en la 2.ª posición.',
  },
  {
    id: 'dom',
    name: 'Dominadas',
    carga: 'corporal',
    presc: 'kg',
    rest: 120,
    max: 'dominadas',
    series: [
      { r: 6, k: 10 },
      { r: 6, k: 10 },
      { r: 0, k: 0, f: true },
    ],
  },
  {
    id: 'lat',
    name: 'Elevaciones laterales',
    carga: 'par',
    presc: 'kg',
    rest: 60,
    series: [
      { r: 15, k: 8 },
      { r: 15, k: 8 },
      { r: 15, k: 8 },
    ],
    notaMia: 'Con 8 llego justo a 15.',
  },
];

// ——— Superseries (lib/entreno/grupos) ———
/** [primero, último] del bloque que contiene a i (enlazado con `superset` = «sigue el próximo»). */
export function rango(exs, i) {
  let a = i,
    b = i;
  while (a > 0 && exs[a - 1].superset) a--;
  while (b < exs.length - 1 && exs[b].superset) b++;
  return [a, b];
}
export function etiquetas(exs) {
  const out = {};
  let L = 0;
  for (let i = 0; i < exs.length; ) {
    const [a, b] = rango(exs, i);
    if (b > a) {
      const letra = 'ABCDEF'[L++ % 6];
      for (let k = a; k <= b; k++) out[k] = letra + (k - a + 1);
    }
    i = b + 1;
  }
  return out;
}
export const nombreBloque = (n) => (n === 2 ? 'Biserie' : n === 3 ? 'Triserie' : 'Serie gigante');

// ——— Sesión (lib/entreno/sesion): reducer puro ———
export const objetivo = (e, k) => {
  const s = e.series[Math.min(k, e.series.length - 1)];
  const reps = s.f ? s.r || 8 : s.r;
  let kg = 0;
  if (e.presc === 'pct') kg = redondear((MAXIMOS[e.max].kg * s.p) / 100, e.barra);
  else if (e.presc === 'aa') kg = e.ultima?.[k] ?? e.ultima?.at(-1) ?? 0;
  else kg = s.k;
  return { reps, kg, pct: s.p, fallo: !!s.f, aa: e.presc === 'aa' };
};
export function nueva(exs) {
  const t = objetivo(exs[0], 0);
  return {
    exs,
    hechas: exs.map(() => []),
    ex: 0,
    reps: t.reps,
    kg: t.kg,
    descanso: null,
    notasDia: {},
    start: Date.now() - 23 * 60e3 - 14e3,
    fin: false,
  };
}
const pendiente = (s, j) => s.hechas[j].length < s.exs[j].series.length;
function siguiente(s, i) {
  const [a, b] = rango(s.exs, i);
  for (let j = i + 1; j <= b; j++) if (pendiente(s, j)) return { next: j, descansa: false };
  for (let j = a; j <= b; j++) if (pendiente(s, j)) return { next: j, descansa: true };
  for (let j = 0; j < s.exs.length; j++) if (pendiente(s, j)) return { next: j, descansa: true };
  return { next: -1, descansa: true };
}
export const descansoDe = (s, i) => s.exs[rango(s.exs, i)[1]].rest;
/** Valores con que arranca la serie k del ejercicio j: el objetivo o, si no hay, lo último que hizo hoy. */
function arranque(s, j) {
  const e = s.exs[j],
    k = s.hechas[j].length,
    prev = s.hechas[j].at(-1);
  const t = objetivo(e, k);
  if (e.presc === 'kg' && prev && !e.series[k]) return { reps: prev.reps, kg: prev.kg };
  return { reps: t.reps, kg: t.kg };
}
export function reducir(s, a) {
  switch (a.t) {
    case 'ajustar':
      return { ...s, ...a.v };
    case 'completar': {
      // Durante el descanso no se puede marcar otra serie: primero se salta o termina el descanso.
      if (s.descanso && s.descanso.fin > Date.now()) return s;
      const hechas = s.hechas.map((h, j) => (j === s.ex ? [...h, { reps: s.reps, kg: s.kg, t: Date.now() }] : h));
      const n = { ...s, hechas };
      const { next, descansa } = siguiente(n, s.ex);
      const dur = descansa ? descansoDe(n, s.ex) : 0;
      const descanso = dur ? { fin: Date.now() + dur * 1000, dur, base: dur } : null;
      if (next < 0) return { ...n, descanso: null, fin: true };
      return { ...n, ex: next, ...arranque(n, next), descanso };
    }
    case 'deshacer': {
      let best = null;
      s.hechas.forEach((h, j) => h.forEach((x, k) => (!best || x.t > best.x.t) && (best = { j, k, x })));
      if (!best) return s;
      const hechas = s.hechas.map((h, j) => (j === best.j ? h.slice(0, -1) : h));
      return { ...s, hechas, ex: best.j, reps: best.x.reps, kg: best.x.kg, descanso: null, fin: false };
    }
    case 'editar': {
      const hechas = s.hechas.map((h, j) => (j === a.ex ? h.map((x, k) => (k === a.k ? { ...x, ...a.v } : x)) : h));
      return { ...s, hechas };
    }
    case 'irA': {
      const [p, b] = rango(s.exs, a.ex);
      let j = a.ex;
      if (!pendiente(s, j))
        for (let k = p; k <= b; k++)
          if (pendiente(s, k)) {
            j = k;
            break;
          }
      return { ...s, ex: j, ...arranque(s, j), descanso: null };
    }
    case 'descanso': {
      if (!s.descanso) return s;
      const queda = Math.max(0, s.descanso.fin - Date.now());
      const nuevo = a.fijar != null ? a.fijar * 1000 : Math.min(600e3, Math.max(0, queda + a.delta * 1000));
      return {
        ...s,
        descanso: { ...s.descanso, fin: Date.now() + nuevo, dur: a.fijar ?? Math.max(s.descanso.dur, Math.ceil(nuevo / 1000)) },
      };
    }
    case 'saltar':
      return { ...s, descanso: null };
    case 'nota':
      return { ...s, notasDia: { ...s.notasDia, [a.ex]: a.texto } };
  }
  return s;
}
/** Estado del ejercicio para la lista: hecho, a medias o pendiente. */
export const estadoEj = (s, j) => (s.hechas[j].length >= s.exs[j].series.length ? 'hecho' : s.hechas[j].length ? 'medias' : 'pendiente');
/** Cómo se ve el objetivo de una serie: «4 al 65 %», «al fallo», «10 · AA». */
export function textoObjetivo(e, k) {
  const s = e.series[Math.min(k, e.series.length - 1)];
  const reps = s.f ? 'al fallo' : `${s.r} reps`;
  if (e.presc === 'pct') return `${reps} al ${s.p} %`;
  if (e.presc === 'aa') return `${reps} · autoajuste`;
  return reps;
}

// ——— Aviso de fin de descanso (lib/entreno/aviso) ———
export const ajustes = { sonido: true, vibracion: true, pantalla: true, descanso: 'completa' };
let ctx;
export function aviso() {
  if (ajustes.vibracion) navigator.vibrate?.([180, 90, 180]);
  if (!ajustes.sonido) return;
  try {
    ctx ??= new AudioContext();
    [0, 0.22].forEach((d, i) => {
      const o = ctx.createOscillator(),
        g = ctx.createGain();
      o.frequency.value = i ? 1175 : 880;
      g.gain.setValueAtTime(0.0001, ctx.currentTime + d);
      g.gain.exponentialRampToValueAtTime(0.3, ctx.currentTime + d + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + d + 0.2);
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + d);
      o.stop(ctx.currentTime + d + 0.22);
    });
  } catch {
    /* sin audio */
  }
}

// ——— UI comunes ———
export function toast(t) {
  document.querySelector('.toast')?.remove();
  const el = Object.assign(document.createElement('div'), { className: 'toast', role: 'status', textContent: t });
  document.body.append(el);
  setTimeout(() => el.remove(), 2200);
}
/** Abre una hoja desde abajo. `render(el, cerrar)` la llena. */
export function hoja(render, label) {
  const scrim = document.createElement('div');
  scrim.className = 'scrim';
  scrim.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(label)}"><div class="grip"></div><div class="body" style="display:contents"></div></div>`;
  const cerrar = () => {
    scrim.remove();
    document.removeEventListener('keydown', onKey);
  };
  const onKey = (e) => e.key === 'Escape' && cerrar();
  scrim.addEventListener('click', (e) => e.target === scrim && cerrar());
  document.addEventListener('keydown', onKey);
  document.body.append(scrim);
  render(scrim.querySelector('.body'), cerrar);
  scrim.querySelector('button, input')?.focus({ preventScroll: true });
  return cerrar;
}
/** NumEdit: un botón con el número que, al tocarlo, pasa a input. Delegado: data-num="clave". */
export function numEdit(root, onSet) {
  root.addEventListener('click', (e) => {
    const b = e.target.closest('button.numedit');
    if (!b) return;
    const inp = document.createElement('input');
    inp.className = b.className;
    inp.style.cssText = b.style.cssText;
    inp.inputMode = b.dataset.int ? 'numeric' : 'decimal';
    inp.enterKeyHint = 'done';
    inp.value = b.textContent.trim();
    inp.setAttribute('aria-label', b.getAttribute('aria-label') || 'Valor');
    b.replaceWith(inp);
    inp.focus();
    inp.select();
    let listo = false;
    const fin = (ok) => {
      if (listo) return;
      listo = true;
      const n = Number(inp.value.trim().replace(',', '.'));
      if (ok && inp.value.trim() !== '' && Number.isFinite(n) && n >= 0) onSet(b.dataset.num, n);
      else inp.replaceWith(b);
    };
    inp.addEventListener('blur', () => fin(true), { once: true });
    inp.addEventListener('keydown', (k) => {
      if (k.key === 'Enter') inp.blur();
      if (k.key === 'Escape') fin(false);
    });
  });
}
export const nb = (key, val, size, label, int) =>
  `<button type="button" class="numedit" data-num="${key}" ${int ? 'data-int="1"' : ''} style="font-size:${size}px" aria-label="${esc(label)}: ${fmt(val)}. Tocá para escribirlo">${fmt(val)}</button>`;

// ——— Calculadora (popup) ———
export function calculadora({ kg = 60, barra = 20, tab = 'discos', usar } = {}) {
  const st = { tab, kg, barra, lev: 'banca', pct: 75, rmKg: 90, rmReps: 5 };
  hoja((el, cerrar) => {
    const draw = () => {
      let cuerpo = '';
      if (st.tab === 'discos') {
        const c = cargar(st.kg, st.barra);
        cuerpo = `
        <div class="card" style="display:flex;flex-direction:column;gap:12px;padding:14px 16px">
          <div class="row" style="justify-content:space-between">
            <button class="round" style="background:var(--s2)" data-d="-2.5" aria-label="Menos 2,5 kg">${ic('minus')}</button>
            <div style="text-align:center"><span>${nb('kg', st.kg, 56, 'Peso total')}</span><div class="label">kg en total</div></div>
            <button class="round" style="background:var(--s2)" data-d="2.5" aria-label="Más 2,5 kg">${ic('plus')}</button>
          </div>
          <div class="seg" role="radiogroup" aria-label="Barra">${BARRAS.map((b) => `<button role="radio" aria-checked="${b === st.barra}" class="${b === st.barra ? 'on' : ''}" data-b="${b}">${nombreBarra(b)}</button>`).join('')}</div>
        </div>
        <div class="card" style="padding:10px 8px 14px">
          ${c.corto ? `<p class="note" style="padding:20px 8px;text-align:center">Es menos que la barra de ${st.barra} kg.</p>` : barbellSVG(st.kg, st.barra)}
          <div style="padding:6px 8px 0;display:flex;flex-direction:column;gap:8px">
            <div class="row" style="justify-content:space-between"><span class="label">Por lado</span><span class="num" style="font-size:22px">${c.corto ? '—' : fmt((st.kg - st.barra) / 2) + ' kg'}</span></div>
            <div class="plates-list">${c.corto ? '' : plateChips(c.lado)}</div>
            ${c.resto > 0 ? `<p class="note" style="color:var(--noTx)">No se puede armar justo: faltan ${fmt(c.resto)} kg por lado.</p>` : ''}
            ${st.barra === 0 ? '<p class="note">Barra hueca: el peso es solo el de los discos.</p>' : ''}
          </div>
        </div>`;
      } else if (st.tab === 'pct') {
        const m = MAXIMOS[st.lev];
        const base = st.lev === 'dominadas' ? PC + m.lastre : m.kg;
        const res =
          st.lev === 'dominadas' ? Math.max(0, Math.round(((base * st.pct) / 100 - PC) / 2.5) * 2.5) : redondear((base * st.pct) / 100, 20);
        cuerpo = `
        <div class="row" style="gap:6px;overflow-x:auto;scrollbar-width:none;margin:0 -16px;padding:0 16px">${Object.entries(MAXIMOS)
          .map(([k, v]) => `<button class="chip ${k === st.lev ? 'on' : ''}" data-l="${k}">${v.nombre}</button>`)
          .join('')}</div>
        <div class="card" style="display:flex;flex-direction:column;gap:14px">
          <div class="row" style="justify-content:space-between"><span class="label">Tu máximo</span><span><span class="num" style="font-size:22px">${st.lev === 'dominadas' ? '+' + fmt(m.lastre) : fmt(m.kg)}</span> <span class="note">kg · ${m.de}</span></span></div>
          <div class="row" style="justify-content:center;gap:16px">
            <button class="round" style="background:var(--s2)" data-p="-5" aria-label="Menos 5 %">${ic('minus')}</button>
            <div style="text-align:center"><span>${nb('pct', st.pct, 56, 'Porcentaje', true)}</span><div class="label">%</div></div>
            <button class="round" style="background:var(--s2)" data-p="5" aria-label="Más 5 %">${ic('plus')}</button>
          </div>
          <div style="background:var(--s2);border-radius:var(--r);padding:12px 14px" class="row">
            <span class="grow label" style="color:var(--tx)">${st.lev === 'dominadas' ? 'Lastre a colgar' : 'A cargar'}</span>
            <span class="num" style="font-size:34px;color:var(--yTx)">${st.lev === 'dominadas' ? '+' : ''}${fmt(res)}</span><span class="label">kg</span>
          </div>
          ${st.lev === 'dominadas' ? `<p class="note">Sobre tu peso (${PC} kg) + lastre. Redondeado a 2,5 kg.</p>` : '<p class="note">Redondeado a lo que se puede cargar con los discos del gimnasio.</p>'}
        </div>
        <div class="card" style="padding:8px 6px">${[50, 55, 60, 65, 70, 75, 80, 85, 90, 95]
          .map((p) => {
            const v =
              st.lev === 'dominadas' ? Math.max(0, Math.round(((base * p) / 100 - PC) / 2.5) * 2.5) : redondear((base * p) / 100, 20);
            return `<button class="row" data-pp="${p}" style="width:100%;height:40px;padding:0 10px;border-radius:10px;${p === st.pct ? 'background:var(--s2)' : ''}"><span class="num grow" style="text-align:left;font-size:19px;color:var(--tx2)">${p} %</span><span class="num" style="font-size:19px">${st.lev === 'dominadas' ? '+' : ''}${fmt(v)} kg</span></button>`;
          })
          .join('')}</div>`;
      } else {
        const rm = epley(st.rmKg, st.rmReps);
        cuerpo = `
        <div class="card" style="display:flex;flex-direction:column;gap:14px">
          <div class="row" style="justify-content:center;gap:10px;align-items:flex-end">
            <div style="text-align:center"><span>${nb('rmKg', st.rmKg, 52, 'Kilos levantados')}</span><div class="label">kg</div></div>
            <span class="num" style="font-size:34px;color:var(--tx3);padding-bottom:22px">×</span>
            <div style="text-align:center"><span>${nb('rmReps', st.rmReps, 52, 'Repeticiones', true)}</span><div class="label">reps</div></div>
          </div>
          <div style="background:var(--s2);border-radius:var(--r);padding:12px 14px" class="row">
            <span class="grow label" style="color:var(--tx)">1RM estimado</span>
            <span class="num" style="font-size:34px;color:var(--yTx)">${fmt(Math.round(rm * 2) / 2)}</span><span class="label">kg</span>
          </div>
          <p class="note">Fórmula de Epley. Sirve con 1 a 12 repeticiones; con más, se aleja de la realidad.</p>
          ${st.rmReps === 1 ? `<button class="btn primary" data-guardar>${ic('check', 20)}Guardar como máximo probado</button>` : ''}
        </div>
        <div class="card" style="padding:8px 6px">
          ${[
            [1, 100],
            [2, 95],
            [3, 93],
            [4, 90],
            [5, 87],
            [6, 85],
            [8, 80],
            [10, 75],
            [12, 70],
          ]
            .map(
              ([r, p]) =>
                `<div class="row" style="height:38px;padding:0 10px"><span class="num grow" style="font-size:19px;color:var(--tx2)">${r} ${r === 1 ? 'rep' : 'reps'}</span><span class="note" style="width:52px">${p} %</span><span class="num" style="font-size:19px;width:72px;text-align:right">${fmt(Math.round((rm * p) / 100 / 2.5) * 2.5)} kg</span></div>`,
            )
            .join('')}
        </div>`;
      }
      el.innerHTML = `
        <div class="row"><h2 class="grow">Calculadora</h2><button class="round" style="background:var(--s1)" data-x aria-label="Cerrar">${ic('x', 20)}</button></div>
        <div class="seg" role="tablist">${[
          ['discos', 'Discos'],
          ['pct', '% del máximo'],
          ['rm', '1RM'],
        ]
          .map(
            ([k, l]) =>
              `<button role="tab" aria-selected="${k === st.tab}" class="${k === st.tab ? 'on' : ''}" data-t="${k}">${l}</button>`,
          )
          .join('')}</div>
        ${cuerpo}
        ${usar && st.tab === 'discos' ? `<button class="cta" data-usar><span>Usar ${fmt(st.kg)} kg en la serie</span>${ic('check', 26)}</button>` : ''}`;
    };
    el.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      const d = b.dataset;
      if ('x' in d) return cerrar();
      if (d.t) st.tab = d.t;
      if (d.d) st.kg = Math.max(0, st.kg + Number(d.d));
      if (d.b) st.barra = Number(d.b);
      if (d.l) st.lev = d.l;
      if (d.p) st.pct = Math.min(100, Math.max(30, st.pct + Number(d.p)));
      if (d.pp) st.pct = Number(d.pp);
      if ('guardar' in d) {
        toast(`Máximo probado guardado: ${fmt(st.rmKg)} kg`);
        return cerrar();
      }
      if ('usar' in d) {
        usar(st.kg);
        return cerrar();
      }
      if (!b.classList.contains('numedit')) draw();
    });
    numEdit(el, (k, n) => {
      st[k] =
        k === 'pct'
          ? Math.min(100, Math.max(1, Math.round(n)))
          : k === 'rmReps'
            ? Math.min(30, Math.max(1, Math.round(n)))
            : Math.min(1000, n);
      draw();
    });
    draw();
  }, 'Calculadora');
}

// ——— Barra del mockup: tema y navegación entre mockups ———
export function mockBar(extra = '') {
  const el = document.createElement('nav');
  el.className = 'mock';
  el.setAttribute('aria-label', 'Controles del mockup');
  const pref = (() => {
    try {
      return localStorage.getItem('ga81.tema');
    } catch {
      return null;
    }
  })();
  if (pref) document.documentElement.dataset.mode = pref;
  const pinta = () => {
    const light = document.documentElement.dataset.mode === 'light';
    el.innerHTML = `<button class="mock-hide" data-min aria-label="Achicar controles">${ic('dots', 16)}</button><a href="index.html">Mockups</a><button data-tema>${light ? 'Oscuro' : 'Claro'}</button>${extra}`;
  };
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if ('min' in b.dataset) el.classList.toggle('min');
    if ('tema' in b.dataset) {
      const light = document.documentElement.dataset.mode !== 'light';
      document.documentElement.dataset.mode = light ? 'light' : 'dark';
      try {
        localStorage.setItem('ga81.tema', light ? 'light' : 'dark');
      } catch {
        /* sin almacenamiento */
      }
      pinta();
    }
  });
  pinta();
  document.body.append(el);
  return el;
}

// ——— Ordenar arrastrando (mouse y dedo) ———
/**
 * Arrastrar desde `handleSel` reordena los `itemSel` (hermanos dentro de una lista).
 * Al agarrar, la lista se compacta (clase `ordenando`: solo queda la cabecera `.cab` de cada tarjeta), la tarjeta
 * sigue al puntero y en su lugar queda un hueco; las demás se corren con animación. Al soltar: `onDrop(desde, hasta)`.
 * Con teclado: ↑ / ↓ sobre el agarre mueve un lugar (`onDrop(desde, hasta, true)`).
 */
export function ordenable(container, itemSel, handleSel, onDrop) {
  const reducido = matchMedia('(prefers-reduced-motion: reduce)').matches;
  container.addEventListener('pointerdown', (e) => {
    const h = e.target.closest(handleSel);
    if (!h || e.button > 0) return;
    e.preventDefault();
    const item = h.closest(itemSel);
    const lista = item.parentElement;
    const hermanos = () => [...lista.children].filter((x) => x.matches(itemSel) && x !== item);
    const desde = [...lista.children].filter((x) => x.matches(itemSel)).indexOf(item);

    // 1) Compactar y medir con la lista ya compacta.
    container.classList.add('ordenando');
    const r = item.getBoundingClientRect();
    const hr = h.getBoundingClientRect();
    const offY = hr.top + hr.height / 2 - r.top;

    // 2) Hueco en el lugar de la tarjeta y la tarjeta flotando bajo el puntero.
    const hueco = document.createElement('div');
    hueco.className = 'orden-hueco';
    hueco.style.height = `${r.height}px`;
    item.before(hueco);
    Object.assign(item.style, {
      position: 'fixed',
      left: `${r.left}px`,
      width: `${r.width}px`,
      top: `${e.clientY - offY}px`,
      zIndex: 40,
      pointerEvents: 'none',
      margin: 0,
    });
    item.classList.add('arrastrando');
    try {
      h.setPointerCapture(e.pointerId);
    } catch {
      /* puntero sintético */
    }

    let y = e.clientY;
    let raf = 0;
    // Posición de layout (sin transformaciones de la animación) relativa a la lista: no tiembla en el borde.
    const medio = (x) => x.offsetTop + x.offsetHeight / 2;
    const ubicar = () => {
      item.style.top = `${y - offY}px`;
      const yLista = y - lista.getBoundingClientRect().top;
      const otros = hermanos();
      const antes = otros.find((x) => yLista < medio(x)) ?? null;
      let sig = hueco.nextElementSibling;
      while (sig && !sig.matches(itemSel)) sig = sig.nextElementSibling;
      if (sig === item) sig = sig.nextElementSibling;
      if (sig === antes) return;
      // FLIP: dónde estaban, mover el hueco, animar desde la posición vieja.
      const antesPos = new Map(otros.map((x) => [x, x.getBoundingClientRect().top]));
      if (antes) antes.before(hueco);
      else (otros.at(-1) ?? hueco).after(hueco);
      if (reducido) return;
      otros.forEach((x) => {
        const dy = antesPos.get(x) - x.getBoundingClientRect().top;
        if (dy)
          x.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 160, easing: 'cubic-bezier(.2,.7,.2,1)' });
      });
    };
    // Desplazamiento automático cerca de los bordes de la ventana.
    const bucle = () => {
      const v = y < 90 ? -Math.ceil((90 - y) / 6) : y > innerHeight - 120 ? Math.ceil((y - innerHeight + 120) / 6) : 0;
      if (v) {
        scrollBy(0, v);
        ubicar();
      }
      raf = requestAnimationFrame(bucle);
    };
    raf = requestAnimationFrame(bucle);
    const mover = (ev) => {
      y = ev.clientY;
      ubicar();
    };
    const soltar = () => {
      cancelAnimationFrame(raf);
      h.removeEventListener('pointermove', mover);
      const hasta = [...lista.children].filter((x) => x === hueco || (x.matches(itemSel) && x !== item)).indexOf(hueco);
      const fin = () => {
        hueco.replaceWith(item);
        item.removeAttribute('style');
        item.classList.remove('arrastrando');
        container.classList.remove('ordenando');
        onDrop(desde, hasta);
      };
      if (reducido) return fin();
      const destino = hueco.getBoundingClientRect().top;
      item.animate([{ top: item.style.top }, { top: `${destino}px` }], { duration: 140, easing: 'cubic-bezier(.2,.7,.2,1)' }).onfinish =
        fin;
    };
    h.addEventListener('pointermove', mover);
    h.addEventListener('pointerup', soltar, { once: true });
    h.addEventListener('pointercancel', soltar, { once: true });
  });
  container.addEventListener('keydown', (e) => {
    const h = e.target.closest(handleSel);
    if (!h || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
    e.preventDefault();
    const items = [...container.querySelectorAll(itemSel)];
    const desde = items.indexOf(h.closest(itemSel));
    const hasta = desde + (e.key === 'ArrowUp' ? -1 : 1);
    if (hasta >= 0 && hasta < items.length) onDrop(desde, hasta, true);
  });
}
/** Mueve un elemento de un array y deja la superserie prolija (el último no puede quedar enlazado). */
export function mover(arr, desde, hasta) {
  if (desde === hasta || desde < 0 || hasta < 0) return arr;
  const [x] = arr.splice(desde, 1);
  arr.splice(hasta, 0, x);
  arr.forEach((e, i) => i === arr.length - 1 && (e.superset = false));
  return arr;
}
