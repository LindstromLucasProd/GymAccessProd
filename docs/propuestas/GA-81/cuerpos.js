/* Cuerpos de la pantalla de entrenar. Variante elegida: Tablero, y la planilla de vueltas cuando el ejercicio está en una superserie. */
import { MODOS, esc, fmt, ic, nombreBloque, objetivo, rango, textoObjetivo } from './core.js';
import { pie } from './entreno.js';

/** B · Planilla de vueltas × ejercicios. */
export function cuerpoVuelta(ctx) {
  const S = ctx.S;
  const [a, b] = rango(S.exs, S.ex);
  const cols = Array.from({ length: b - a + 1 }, (_, i) => a + i);
  const e = S.exs[S.ex];
  const filas = Math.max(...cols.map((j) => S.exs[j].series.length));
  const vuelta = Math.min(S.hechas[S.ex].length + 1, e.series.length);
  const enBloque = cols.length > 1;

  const celda = (j, i) => {
    const x = S.exs[j];
    if (i >= x.series.length) return '<span></span>';
    const h = S.hechas[j][i];
    if (h)
      return `<button class="cell hecho" data-a="editar" data-ex="${j}" data-k="${i}" aria-label="${esc(x.name)}, serie ${i + 1}: ${h.reps} por ${fmt(h.kg)}. Tocá para corregirla"><span class="num">${h.reps}×${fmt(h.kg)}</span><small class="row" style="gap:3px">${ic('check', 12)}hecha</small></button>`;
    const s = x.series[i];
    const t = objetivo(x, i);
    const ahora = j === S.ex && i === S.hechas[j].length;
    const reps = s.f ? 'fallo' : s.r;
    const det = x.presc === 'pct' ? `${s.p} % · ${fmt(t.kg)}` : x.presc === 'aa' ? `AA · ${fmt(t.kg)}` : `${fmt(t.kg)} kg`;
    return `<${ahora ? 'div' : 'button'} class="cell ${ahora ? 'ahora' : i === S.hechas[j].length ? 'prox' : ''}" ${ahora ? '' : `data-a="ir" data-ex="${j}"`}><span class="num">${ahora ? 'Ahora' : reps}</span><small>${ahora ? `${reps} · ${det}` : det}</small></${ahora ? 'div' : 'button'}>`;
  };
  const grid = `grid-template-columns: 34px repeat(${cols.length}, minmax(0, 1fr))`;
  const planilla = `
          <div class="planilla${enBloque ? '' : ' wide'}" role="table" aria-label="Series por vuelta">
            <div class="pl-head" style="${grid}" role="row"><span>${enBloque ? 'Vta.' : 'Serie'}</span>${cols.map((j) => `<span class="ellipsis" role="columnheader">${ctx.et[j] ? `<b class="num" style="color:var(--supTx);font-size:15px">${ctx.et[j]}</b> ` : ''}${esc(enBloque ? S.exs[j].name : MODOS[S.exs[j].carga].corto + ' · kg')}</span>`).join('')}</div>
            ${Array.from({ length: filas }, (_, i) => `<div class="pl-row" style="${grid}" role="row"><span class="num">${i + 1}</span>${cols.map((j) => celda(j, i)).join('')}</div>`).join('')}
          </div>`;

  const tarjetas = enBloque
    ? `<div class="ejs-bloque">${cols.map((j) => `<button class="${j === S.ex ? 'on' : ''}" data-a="ir" data-ex="${j}" aria-pressed="${j === S.ex}"><span class="row" style="gap:6px"><b class="num" style="color:var(--supTx);font-size:18px">${ctx.et[j]}</b>${ic(S.exs[j].carga, 18)}</span><b>${esc(S.exs[j].name)}</b><span class="note">${MODOS[S.exs[j].carga].label}</span></button>`).join('')}</div>`
    : '';
  const notas = [
    e.notaProfe && ['Profe', e.notaProfe],
    e.notaMia && ['Mi nota', e.notaMia],
    S.notasDia[S.ex] && ['Hoy', S.notasDia[S.ex]],
  ].filter(Boolean);

  return `
          <section class="ex-head">
            <div class="row" style="align-items:flex-end">
              <div class="grow">
                <div class="ex-tags" style="margin-bottom:6px">${enBloque ? `<span class="tag sup">${ic('link', 14)}${nombreBloque(cols.length)} · sin descanso entre ejercicios</span>` : ctx.tagsDe(S.ex)}</div>
                <h1 style="font-size:26px">${enBloque ? `Superserie ${ctx.et[a][0]}` : esc(e.name)}</h1>
              </div>
              <div style="text-align:right;flex:none"><span class="num" style="font-size:40px;line-height:.9">${vuelta}<span style="color:var(--tx3);font-size:26px">/${e.series.length}</span></span><div class="label">${enBloque ? 'vuelta' : 'serie'}</div></div>
            </div>
            ${enBloque ? '' : `<div class="ex-carga">${ic(e.carga, 20)}<span>${MODOS[e.carga].label}</span></div>`}
          </section>
          ${tarjetas}
          ${planilla}
          ${notas.length ? `<button class="nota-btn" data-a="notas">${ic('note', 18)}<span>${notas.map(([t, n]) => `<small>${t}</small>${esc(n)}`).join('<br>')}</span></button>` : ''}
          ${enBloque ? `<div class="label" style="margin-bottom:-6px">Ahora: <span style="color:var(--tx)">${ctx.et[S.ex]} · ${esc(e.name)}</span></div>` : ''}
          <div class="mini-step">${ctx.stepperReps(true)}${ctx.stepperKg(true)}</div>
          <div class="row" style="justify-content:space-between;margin-top:-4px"><span class="note">${esc(e.carga === 'par' ? `2 × ${fmt(S.kg)} = ${fmt(S.kg * 2)} kg en total` : e.carga === 'una' ? 'Una mancuerna, por brazo' : e.carga === 'corporal' ? `Tu peso + ${fmt(S.kg)} kg` : e.carga === 'barra' ? `${fmt((S.kg - e.barra) / 2)} kg por lado (barra de ${e.barra})` : 'Lo que marca la máquina')}</span>${e.carga === 'barra' ? `<button class="calc-mini" data-a="calc">${ic('calc', 16)}Discos</button>` : ''}</div>
          ${pie(ctx)}`;
}

/** A · Tablero: la serie actual manda. */
export function cuerpoTablero(ctx) {
  const S = ctx.S;
  const e = S.exs[S.ex];
  const k = S.hechas[S.ex].length;
  const et = ctx.et[S.ex];
  const notas = [
    e.notaProfe &&
      `<button class="nota-btn" data-a="notas">${ic('note', 18)}<span><small>Nota del profe</small>${esc(e.notaProfe)}</span></button>`,
    e.notaMia && `<button class="nota-btn" data-a="notas">${ic('note', 18)}<span><small>Mi nota</small>${esc(e.notaMia)}</span></button>`,
    S.notasDia[S.ex] &&
      `<button class="nota-btn" data-a="notas">${ic('note', 18)}<span><small>Hoy</small>${esc(S.notasDia[S.ex])}</span></button>`,
  ].filter(Boolean);
  const chips = e.series
    .map((s, i) => {
      const h = S.hechas[S.ex][i];
      if (h)
        return `<button class="set hecho" data-a="editar" data-ex="${S.ex}" data-k="${i}" aria-label="Serie ${i + 1}: ${h.reps} por ${fmt(h.kg)} kilos. Tocá para corregirla"><span class="num">${h.reps}×${fmt(h.kg)}</span><small class="row" style="gap:3px">${ic('check', 12)}serie ${i + 1}</small></button>`;
      const t = objetivo(e, i);
      const sub = e.presc === 'pct' ? `${s.p} %` : s.f ? 'fallo' : e.presc === 'aa' ? `${s.r} · AA` : `${s.r}×${fmt(s.k)}`;
      return `<div class="set ${i === k ? 'ahora' : ''}"><span class="num">${i === k ? 'Ahora' : i + 1}</span><small>${s.f && e.presc === 'pct' ? s.p + ' % · fallo' : sub}</small></div>`;
    })
    .join('');
  return `
          <section class="ex-head">
            <div class="ex-tags">${ctx.tagsDe(S.ex)}</div>
            <h1>${et ? `<span class="num" style="color:var(--supTx)">${et}</span> ` : ''}${esc(e.name)}</h1>
            <div class="ex-obj">Serie ${k + 1} de ${e.series.length} · <b>${textoObjetivo(e, k)}</b></div>
            <div class="ex-carga">${ic(e.carga, 20)}<span>${MODOS[e.carga].label}${e.presc === 'aa' ? ' · arranca con lo de la última vez' : ''}</span></div>
          </section>
          ${notas.length ? `<div class="notas">${notas.join('')}</div>` : ''}
          <div class="sets" role="list" aria-label="Series">${chips}</div>
          <div class="steppers">${ctx.stepperReps()}${ctx.stepperKg()}</div>
          ${pie(ctx)}`;
}

/** Elegida: Tablero; en una superserie, la planilla. */
export function cuerpoElegido(ctx) {
  const [a, b] = rango(ctx.S.exs, ctx.S.ex);
  return b > a ? cuerpoVuelta(ctx) : cuerpoTablero(ctx);
}
