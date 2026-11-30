/* Pantalla de entrenar: lo que comparten las dos variantes (arriba, descanso, lista, menú, editar serie, notas, fin). */
import {
  ic,
  fmt,
  esc,
  reloj,
  nb,
  numEdit,
  hoja,
  toast,
  calculadora,
  mockBar,
  aviso,
  ajustes,
  RUTINA,
  MODOS,
  nueva,
  reducir,
  rango,
  etiquetas,
  nombreBloque,
  objetivo,
  estadoEj,
  textoObjetivo,
  textoCarga,
  cargar,
  plateChips,
  epley,
  MAXIMOS,
} from './core.js';

export function montar(phone, cuerpo) {
  let S = nueva(RUTINA);
  // Arranca con dos series de banca hechas, para que haya algo que deshacer y editar.
  S = reducir(reducir(S, { t: 'completar' }), { t: 'saltar' });
  S = reducir(reducir(S, { t: 'completar' }), { t: 'saltar' });
  if (new URLSearchParams(location.search).get('descanso') === 'barra') ajustes.descanso = 'barra';
  /** El alumno achicó el descanso a pantalla completa: se ve como barra hasta el próximo descanso. */
  let achicado = false;
  let avisado = false;

  const exs = S.exs;
  const et = etiquetas(exs);
  const ctx = {
    get S() {
      return S;
    },
    et,
    disp: (a) => {
      if (a.t === 'completar') achicado = false;
      S = reducir(S, a);
      render();
    },
    stepperKg,
    stepperReps,
    tagsDe,
    calc,
  };

  function tagsDe(i) {
    const e = exs[i];
    const [a, b] = rango(exs, i);
    const t = [];
    if (b > a) t.push(`<span class="tag sup">${ic('link', 14)}Superserie ${et[i][0]} · ${nombreBloque(b - a + 1)}</span>`);
    if (e.presc === 'pct') t.push(`<span class="tag y">% del máximo · ${fmt(MAXIMOS[e.max].kg)} kg</span>`);
    if (e.presc === 'aa') t.push(`<span class="tag" title="Autoajuste: arranca con lo de la última vez">AA · autoajuste</span>`);
    return t.join('');
  }
  function lblKg(e) {
    return e.carga === 'par' ? 'POR MANCUERNA' : e.carga === 'una' ? 'KG · 1 MANCUERNA' : e.carga === 'corporal' ? 'LASTRE KG' : 'KG';
  }
  function stepperReps(compact) {
    return `<div class="stepper">
      <button class="pm" data-a="reps" data-v="-1" aria-label="Menos reps">${ic('minus', compact ? 24 : 30)}</button>
      <div class="mid">${nb('reps', S.reps, compact ? 38 : 60, 'Repeticiones', true)}<span class="lbl">REPS</span></div>
      <button class="pm" data-a="reps" data-v="1" aria-label="Más reps">${ic('plus', compact ? 24 : 30)}</button>
    </div>`;
  }
  function stepperKg(compact) {
    const e = exs[S.ex];
    return `<div class="stepper">
      <button class="pm" data-a="kg" data-v="-1" aria-label="Menos peso">${ic('minus', compact ? 24 : 30)}</button>
      <div class="mid">${nb('kg', S.kg, compact ? 38 : 60, lblKg(e))}<span class="lbl">${compact ? (e.carga === 'par' ? 'KG C/U' : e.carga === 'corporal' ? 'LASTRE' : 'KG') : lblKg(e)}</span>
        ${compact ? '' : `<span class="sub">${esc(textoCarga(S.kg, e))}</span>`}
        ${e.carga === 'barra' && !compact ? `<button class="calc-mini" data-a="calc">${ic('calc', 16)}Ver discos</button>` : ''}
      </div>
      <button class="pm" data-a="kg" data-v="1" aria-label="Más peso">${ic('plus', compact ? 24 : 30)}</button>
    </div>`;
  }
  function calc() {
    const e = exs[S.ex];
    calculadora({
      kg: e.carga === 'barra' ? S.kg : 60,
      barra: e.barra ?? 20,
      usar: e.carga === 'barra' ? (kg) => ctx.disp({ t: 'ajustar', v: { kg } }) : null,
    });
  }

  function top() {
    const hechos = exs.filter((_, j) => estadoEj(S, j) === 'hecho').length;
    return `<div class="top">
      <a class="round" href="index.html" aria-label="Salir sin perder el entrenamiento">${ic('back')}</a>
      <span class="clock-pill"><span class="num clock" data-reloj>${reloj(Date.now() - S.start)}</span></span>
      <span class="grow"></span>
      <button class="pill" data-a="lista" aria-label="Ejercicios: ${hechos} de ${exs.length} hechos">${ic('list', 20)}<span class="num">${S.ex + 1}/${exs.length}</span></button>
      <button class="round" data-a="calc" aria-label="Calculadora">${ic('calc')}</button>
      <button class="round" data-a="menu" aria-label="Más opciones">${ic('dots')}</button>
    </div>
    <div class="segs" aria-hidden="true">${exs.map((_, j) => `<i class="${j === S.ex ? 'ahora' : estadoEj(S, j)}"></i>`).join('')}</div>`;
  }

  function ultimaSerie() {
    let best = null;
    S.hechas.forEach((h, j) => h.forEach((x, k) => (!best || x.t > best.x.t) && (best = { j, k, x })));
    return best;
  }
  function restFull() {
    const d = S.descanso;
    const queda = d.fin - Date.now();
    const u = ultimaSerie();
    const n = exs[S.ex];
    const k = S.hechas[S.ex].length;
    const c = n.carga === 'barra' ? cargar(S.kg, n.barra) : null;
    return `<div class="rest-full" role="timer" aria-label="Descanso">
      <div class="row">
        <button class="round" data-a="achicar" aria-label="Achicar el descanso y seguir usando la app">${ic('chevD')}</button>
        <span class="label grow">Descanso</span>
        <button class="round" data-a="calc" aria-label="Calculadora">${ic('calc')}</button>
      </div>
      ${u ? `<button class="btn ghost" style="height:36px;padding:0 10px;align-self:center;margin:-6px 0" data-a="editar" data-ex="${u.j}" data-k="${u.k}">Hiciste ${u.x.reps} × ${fmt(u.x.kg)} · Corregir</button>` : ''}
      <div class="num big" data-cuenta>${reloj(queda)}</div>
      <div class="bar"><i data-barra style="width:${Math.max(0, Math.min(100, (queda / (d.dur * 1000)) * 100))}%"></i></div>
      <div class="adj"><button data-a="rest" data-v="-15" aria-label="Quitar 15 segundos">−15</button><button data-a="rest" data-v="15" aria-label="Sumar 15 segundos">+15</button></div>
      <div class="quick" role="group" aria-label="Elegir el descanso">${[60, 90, 120, 180].map((x) => `<button data-a="fijar" data-v="${x}" class="${d.dur === x ? 'on' : ''}">${reloj(x * 1000)}</button>`).join('')}</div>
      <p class="note" style="text-align:center">Solo cambia este descanso. El próximo vuelve a ${reloj(d.base * 1000)}.</p>
      <div class="next-card">
        <span class="label">Sigue</span>
        <b>${esc(n.name)}${et[S.ex] ? ` · ${et[S.ex]}` : ''}</b>
        <span>Serie ${k + 1} de ${n.series.length} · ${textoObjetivo(n, k)} · <span class="num" style="font-size:20px">${fmt(S.kg)} kg</span></span>
        ${c && !c.corto ? `<div class="plates-list"><span class="note">Por lado</span>${plateChips(c.lado)}</div>` : `<span class="note">${esc(textoCarga(S.kg, n))}</span>`}
      </div>
      <button class="btn" style="height:56px;margin-top:auto;font-size:17px" data-a="saltar">${ic('skip', 20)}Saltar descanso</button>
    </div>`;
  }
  function restBar() {
    const d = S.descanso;
    const queda = d.fin - Date.now();
    return `<div class="rest-bar" role="timer" aria-label="Descanso">
      <div class="row" style="gap:6px"><span class="num grow" style="font-size:34px;line-height:1;min-width:64px" data-cuenta>${reloj(queda)}</span>
        <button data-a="rest" data-v="-15" aria-label="Quitar 15 segundos">−15</button><button data-a="rest" data-v="15" aria-label="Sumar 15 segundos">+15</button><button data-a="saltar" aria-label="Saltar descanso">${ic('skip', 20)}</button>${ajustes.descanso === 'completa' ? `<button data-a="agrandar" aria-label="Ver el descanso en pantalla completa">${ic('chevU', 20)}</button>` : ''}</div>
      <div class="bar"><i data-barra style="width:${Math.max(0, Math.min(100, (queda / (d.dur * 1000)) * 100))}%"></i></div>
    </div>`;
  }

  function finPantalla() {
    const series = S.hechas.flat().length;
    const vol = S.hechas.reduce((t, h, j) => t + h.reduce((a, x) => a + x.reps * x.kg * (exs[j].carga === 'par' ? 2 : 1), 0), 0);
    const banca = S.hechas[0].reduce((m, x) => Math.max(m, x.reps <= 12 ? epley(x.kg, x.reps) : 0), 0);
    return `<div class="top"><a class="round" href="index.html" aria-label="Volver">${ic('back')}</a></div>
      <h1 style="font-size:34px;letter-spacing:-.02em;line-height:1.05">Rutina terminada</h1>
      <div class="fin-big"><div><span class="num">${reloj(Date.now() - S.start)}</span><span class="label">tiempo</span></div><div><span class="num">${series}</span><span class="label">series</span></div><div><span class="num">${fmt(Math.round(vol))}</span><span class="label">kg movidos</span></div></div>
      ${banca > 100 ? `<div class="card row">${ic('trend')}<div class="grow"><b>Nuevo máximo estimado en banca</b><div class="note">Antes 100 kg (probado)</div></div><span class="num" style="font-size:30px;color:var(--yTx)">${fmt(Math.round(banca * 2) / 2)}</span></div>` : ''}
      <button class="cta" style="margin-top:auto" data-a="reiniciar"><span>Guardar y volver</span>${ic('check', 26)}</button>
      <button class="btn ghost" data-a="deshacer">${ic('undo', 20)}Deshacer la última serie</button>`;
  }

  function render() {
    if (S.fin) {
      phone.innerHTML = finPantalla();
      return;
    }
    const full = S.descanso && ajustes.descanso === 'completa' && !achicado;
    phone.innerHTML = top() + (S.descanso && !full ? restBar() : '') + cuerpo(ctx) + (full ? restFull() : '');
    avisado = false;
  }

  // ——— Hojas ———
  function lista() {
    hoja((el, cerrar) => {
      const fila = (j) => {
        const e = exs[j],
          est = estadoEj(S, j);
        return `<button class="ej" data-ir="${j}">
          <span class="dot ${est}">${est === 'hecho' ? ic('check', 16) : ''}</span>
          <span class="grow"><b class="ellipsis">${et[j] ? `<span class="num" style="color:var(--supTx)">${et[j]}</span> · ` : ''}${esc(e.name)}</b>
          <span class="s">${S.hechas[j].length}/${e.series.length} series · ${MODOS[e.carga].label}${e.presc === 'pct' ? ' · al %' : e.presc === 'aa' ? ' · AA' : ''}</span></span>
          ${j === S.ex ? '<span class="ahora-tag">Ahora</span>' : ic('chevR', 18)}
        </button>`;
      };
      let html = '';
      for (let i = 0; i < exs.length; ) {
        const [a, b] = rango(exs, i);
        if (b > a) {
          html += `<div class="grupo"><span class="tag sup">${ic('link', 14)}Superserie ${et[a][0]} · se hace por vueltas</span>`;
          for (let j = a; j <= b; j++) html += fila(j);
          html += '</div>';
        } else html += fila(i);
        i = b + 1;
      }
      el.innerHTML = `<h2>Ejercicios</h2><p class="note" style="margin-top:-8px">¿Máquina ocupada? Elegí otro. Cuando lo termines, te traigo de vuelta al que salteaste.</p><div class="ej-list">${html}</div>`;
      el.addEventListener('click', (e) => {
        const b = e.target.closest('[data-ir]');
        if (!b) return;
        cerrar();
        ctx.disp({ t: 'irA', ex: Number(b.dataset.ir) });
      });
    }, 'Ejercicios de la rutina');
  }
  function menu() {
    hoja((el, cerrar) => {
      const sw = (k, t, s) =>
        `<div class="row" style="min-height:56px"><div class="grow"><b style="font-weight:600">${t}</b><div class="note">${s}</div></div><button class="toggle" role="switch" aria-checked="${ajustes[k]}" data-sw="${k}" aria-label="${t}"></button></div>`;
      el.innerHTML = `<h2>Entrenamiento</h2>
        <div class="card" style="padding:8px 16px">
          ${sw('sonido', 'Sonido al terminar el descanso', 'Un pitido corto. Se oye con auriculares si la app está abierta.')}
          ${sw('vibracion', 'Vibración', 'Dos toques cortos.')}
          ${sw('pantalla', 'Pantalla siempre encendida', 'Mientras entrenás, el celular no se bloquea.')}
        </div>
        <div class="card" style="display:flex;flex-direction:column;gap:8px"><b style="font-weight:600">Cómo ver el descanso</b>
          <div class="seg" role="radiogroup" aria-label="Cómo ver el descanso">${[
            ['completa', 'Pantalla completa'],
            ['barra', 'Barra arriba'],
          ]
            .map(
              ([k, l]) =>
                `<button role="radio" aria-checked="${ajustes.descanso === k}" class="${ajustes.descanso === k ? 'on' : ''}" data-modo="${k}">${l}</button>`,
            )
            .join('')}</div>
          <span class="note">En pantalla completa podés achicarlo a la barra en cualquier momento.</span></div>
        <button class="btn" data-probar>${ic('bell', 20)}Probar el aviso</button>
        <button class="btn" data-terminar>Terminar ahora y guardar</button>
        <button class="btn ghost" style="color:var(--noTx)" data-descartar>Descartar el entrenamiento</button>`;
      el.addEventListener('click', (e) => {
        const b = e.target.closest('button');
        if (!b) return;
        if (b.dataset.sw) {
          ajustes[b.dataset.sw] = !ajustes[b.dataset.sw];
          b.setAttribute('aria-checked', ajustes[b.dataset.sw]);
        }
        if (b.dataset.modo) {
          ajustes.descanso = b.dataset.modo;
          el.querySelectorAll('[data-modo]').forEach((x) => {
            x.classList.toggle('on', x === b);
            x.setAttribute('aria-checked', x === b);
          });
          render();
        }
        if ('probar' in b.dataset) aviso();
        if ('terminar' in b.dataset) {
          cerrar();
          S = { ...S, fin: true, descanso: null };
          render();
        }
        if ('descartar' in b.dataset) {
          cerrar();
          toast('Entrenamiento descartado (en el mockup vuelve a empezar)');
          S = nueva(RUTINA);
          render();
        }
      });
    }, 'Opciones del entrenamiento');
  }
  function editar(j, k) {
    const x = S.hechas[j][k];
    const v = { reps: x.reps, kg: x.kg };
    hoja((el, cerrar) => {
      const draw = () => {
        el.innerHTML = `<h2>Corregir la serie ${k + 1}</h2><p class="note" style="margin-top:-8px">${esc(exs[j].name)}. No cambia dónde estás.</p>
        <div class="mini-step">
          <div class="stepper"><button class="pm" data-e="reps" data-v="-1" aria-label="Menos reps">${ic('minus')}</button><div class="mid">${nb('reps', v.reps, 44, 'Reps', true)}<span class="lbl">REPS</span></div><button class="pm" data-e="reps" data-v="1" aria-label="Más reps">${ic('plus')}</button></div>
          <div class="stepper"><button class="pm" data-e="kg" data-v="-2.5" aria-label="Menos peso">${ic('minus')}</button><div class="mid">${nb('kg', v.kg, 44, 'Kilos')}<span class="lbl">KG</span></div><button class="pm" data-e="kg" data-v="2.5" aria-label="Más peso">${ic('plus')}</button></div>
        </div>
        <button class="cta" data-ok><span>Guardar la corrección</span>${ic('check', 26)}</button>`;
      };
      el.addEventListener('click', (e) => {
        const b = e.target.closest('button');
        if (!b) return;
        if (b.dataset.e) {
          v[b.dataset.e] = Math.max(0, v[b.dataset.e] + Number(b.dataset.v));
          draw();
        }
        if ('ok' in b.dataset) {
          cerrar();
          ctx.disp({ t: 'editar', ex: j, k, v });
          toast(`Serie ${k + 1} corregida: ${v.reps} × ${fmt(v.kg)} kg`);
        }
      });
      numEdit(el, (key, n) => {
        v[key] = key === 'reps' ? Math.round(n) : n;
        draw();
      });
      draw();
    }, 'Corregir serie');
  }
  function notas() {
    const e = exs[S.ex];
    hoja((el, cerrar) => {
      el.innerHTML = `<h2>Notas · ${esc(e.name)}</h2>
        <label class="label" for="nd">Nota de hoy <span class="note">· queda en el historial</span></label>
        <textarea id="nd" maxlength="300" placeholder="Ej: me molestó el hombro en la última">${esc(S.notasDia[S.ex] ?? '')}</textarea>
        <label class="label" for="nf">Mi nota fija <span class="note">· la ves cada vez que hagas este ejercicio</span></label>
        <textarea id="nf" maxlength="300" placeholder="Ej: asiento en 4, agarre cerrado">${esc(e.notaMia ?? '')}</textarea>
        <p class="note">Tu profe puede leer las dos en tu ficha.</p>
        <button class="cta" data-ok><span>Guardar notas</span>${ic('check', 26)}</button>`;
      el.querySelector('[data-ok]').addEventListener('click', () => {
        e.notaMia = el.querySelector('#nf').value.trim() || undefined;
        cerrar();
        ctx.disp({ t: 'nota', ex: S.ex, texto: el.querySelector('#nd').value.trim() });
      });
    }, 'Notas del ejercicio');
  }

  // ——— Eventos ———
  phone.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-a]');
    if (!b) return;
    const a = b.dataset.a,
      v = Number(b.dataset.v);
    const e = exs[S.ex];
    if (a === 'reps') ctx.disp({ t: 'ajustar', v: { reps: Math.max(0, S.reps + v) } });
    if (a === 'kg')
      ctx.disp({
        t: 'ajustar',
        v: { kg: Math.max(0, S.kg + v * (e.carga === 'barra' ? 2.5 : e.carga === 'maquina' ? 5 : e.carga === 'corporal' ? 2.5 : 1)) },
      });
    if (a === 'completar') ctx.disp({ t: 'completar' });
    if (a === 'deshacer') ctx.disp({ t: 'deshacer' });
    if (a === 'rest') ctx.disp({ t: 'descanso', delta: v });
    if (a === 'fijar') ctx.disp({ t: 'descanso', fijar: v });
    if (a === 'saltar') ctx.disp({ t: 'saltar' });
    if (a === 'lista') lista();
    if (a === 'menu') menu();
    if (a === 'achicar' || (a === 'calc' && S.descanso)) {
      achicado = true;
      render();
    }
    if (a === 'agrandar') {
      achicado = false;
      render();
    }
    if (a === 'calc') calc();
    if (a === 'notas') notas();
    if (a === 'editar') editar(Number(b.dataset.ex), Number(b.dataset.k));
    if (a === 'ir') ctx.disp({ t: 'irA', ex: Number(b.dataset.ex) });
    if (a === 'reiniciar') {
      toast('Guardado (en el mockup vuelve a empezar)');
      S = nueva(RUTINA);
      render();
    }
  });
  numEdit(phone, (k, n) => ctx.disp({ t: 'ajustar', v: { [k]: k === 'reps' ? Math.min(999, Math.round(n)) : Math.min(1000, n) } }));

  // Reloj y cuenta del descanso: solo se tocan esos nodos (no se redibuja la pantalla cada segundo).
  setInterval(() => {
    const r = phone.querySelector('[data-reloj]');
    if (r) r.textContent = reloj(Date.now() - S.start);
    if (!S.descanso) return;
    const queda = S.descanso.fin - Date.now();
    const cs = phone.querySelectorAll('[data-cuenta]');
    const c = cs[0];
    const barra = phone.querySelector('[data-barra]');
    cs.forEach((x) => (x.textContent = reloj(queda)));
    if (barra) barra.style.width = `${Math.max(0, Math.min(100, (queda / (S.descanso.dur * 1000)) * 100))}%`;
    if (queda <= 0 && !avisado) {
      avisado = true;
      aviso();
      c?.classList.add('fin');
      setTimeout(() => {
        if (S.descanso && S.descanso.fin <= Date.now()) {
          S = { ...S, descanso: null };
          render();
          toast('¡A la próxima serie!');
        }
      }, 900);
    }
  }, 250);

  // Pantalla encendida mientras se entrena (si el navegador lo permite).
  if (ajustes.pantalla) navigator.wakeLock?.request('screen').catch(() => {});
  mockBar();
  render();
}

/** Botón principal, deshacer, notas y «qué sigue». Calcula el próximo paso con el mismo reducer, sin tocar el estado. */
export function pie(ctx) {
  const S = ctx.S;
  const n = reducir(S, { t: 'completar' });
  const e = S.exs[S.ex];
  const k = S.hechas[S.ex].length;
  const hay = S.hechas.some((h) => h.length);
  const prox = n.fin ? null : S.exs[n.ex];
  const label = n.fin
    ? 'Terminar rutina'
    : !n.descanso && n.ex !== S.ex
      ? `Lista · sigue ${ctx.et[n.ex] ?? prox.name}`
      : `Serie ${k + 1} de ${e.series.length} lista`;
  const sigue = n.fin
    ? 'Es la última serie de la rutina.'
    : !n.descanso
      ? `Sin descanso · sigue ${ctx.et[n.ex] ? ctx.et[n.ex] + ' ' : ''}${prox.name}`
      : `Después: descanso de ${reloj(n.descanso.dur * 1000)} · ${n.ex === S.ex ? 'serie ' + (k + 2) : prox.name}`;
  const descansando = !!S.descanso;
  return `<div class="foot">
    ${
      descansando
        ? `<button class="cta" disabled aria-disabled="true" style="opacity:1;background:var(--s2);color:var(--tx2)"><span>Descansando · <span class="num" data-cuenta style="font-size:22px">${reloj(S.descanso.fin - Date.now())}</span></span>${ic('timer', 26)}</button>`
        : `<button class="cta" data-a="completar"><span>${esc(label)}</span>${ic('check', 28)}</button>`
    }
    <div class="tools">
      <button class="btn ghost" data-a="deshacer" ${hay ? '' : 'disabled'}>${ic('undo', 20)}Deshacer</button>
      <button class="btn ghost" data-a="notas">${ic('note', 20)}Notas</button>
    </div>
    <p class="sigue">${esc(sigue)}</p>
  </div>`;
}
