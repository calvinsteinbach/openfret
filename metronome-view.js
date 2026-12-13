// Metronom
import { ac, beatUnit, defaultAccents, meterInfo, Metronome, SOUNDS, tempoMarking } from './audio.js?v=77';
import { $, $$, keepAwake, main, onLeave, S, save, setTop, sheet } from './ui.js?v=77';

let metro = null;
const MDEF = { bpm: 90, num: 4, den: 4, groups: null, acc: {}, sub: 1, swing: false, sound: 'click', volume: .8, countIn: 0, trainer: { on: false, step: 2, every: 4, target: 140 }, mute: { on: false, play: 2, mute: 1 } };
const SIGS = [[2, 4], [3, 4], [4, 4], [5, 4], [6, 4], [7, 4], [2, 2], [3, 2], [4, 2], [3, 8], [5, 8], [6, 8], [7, 8], [9, 8], [11, 8], [12, 8], [6, 16], [9, 16]];
const ACC_NAMES = ['stumm', 'schwach', 'mittel', 'stark'];
export async function viewMetronome() {
  setTop(`<h1>Metronom</h1>`);
  metro = metro || new Metronome();
  const mm = S.metro || {};
  const ms = { ...MDEF, bpm: S.bpm, num: S.beats || 4, sub: S.sub || 1, ...mm, acc: { ...(mm.acc || {}) }, trainer: { ...MDEF.trainer, ...(mm.trainer || {}) }, mute: { ...MDEF.mute, ...(mm.mute || {}) } };
  const info = () => meterInfo(ms.num, ms.den);
  const groups = () => { const g = ms.groups; return g && g.reduce((x, y) => x + y, 0) === ms.num ? g : info().groups; };
  const key = () => `${ms.num}/${ms.den}:${groups().join('+')}`;
  const accents = () => { const a = ms.acc[key()]; return a && a.length === ms.num ? a : defaultAccents(ms.num, ms.den, groups()); };
  const persist = () => save({ metro: ms, bpm: ms.bpm, beats: ms.num, sub: ms.sub });
  const apply = () => {
    Object.assign(metro, { num: ms.num, den: ms.den, groups: groups(), accents: accents(), sub: ms.swing ? 2 : ms.sub, swing: ms.swing, sound: ms.sound, volume: ms.volume, countIn: ms.countIn, trainer: { ...ms.trainer }, mute: { ...ms.mute } });
    if (!metro.running) metro.bpm = ms.bpm; if (metro.out) metro.out.gain.value = ms.volume;
  };
  const unit = () => beatUnit(ms.num, ms.den);
  const stepper = (id, v, min, max) => `<span class="stp"><button data-st="${id}-" aria-label="weniger">−</button><b class="num">${v}</b><button data-st="${id}+" aria-label="mehr">+</button></span>`;
  const subLabels = [[1, 'Aus'], [2, '1/8'], [3, 'Triole'], [4, '1/16'], ['sw', 'Swing']];
  const render = () => {
    const sy = scrollY, inf = info(), g = groups(), acc = accents();
    let pi = 0;
    const pulses = g.map((n, gi) => `<span class="mg">${Array.from({ length: n }, () => { const i = pi++, l = acc[i]; return `<button class="mp l${l}" data-p="${i}" aria-label="Schlag ${i + 1}, ${ACC_NAMES[l]}"><i></i><i></i><i></i></button>`; }).join('')}</span>`).join('');
    const again = !!main.querySelector('.metro');
    main.innerHTML = `<div class="metro${again ? ' again' : ''}">
      <button class="bpm num" id="bpm" aria-label="BPM eingeben">${ms.bpm}</button>
      <div class="mu" id="mu"></div><div class="mn" id="bn"></div>
      <div class="mpulses" id="bt">${pulses}</div>
      ${inf.options ? `<div class="chips mgr" id="gr">${inf.options.map(o => `<button class="chip${o.join('+') === g.join('+') ? ' on' : ''}" data-g="${o.join('+')}">${o.join(' + ')}</button>`).join('')}</div>` : ''}
      <div class="mslide"><button class="btn" data-d="-5">−5</button><button class="btn" data-d="-1">−1</button>
        <input type="range" id="sl" min="20" max="300" value="${ms.bpm}" aria-label="Tempo"><button class="btn" data-d="1">+1</button><button class="btn" data-d="5">+5</button></div>
      <div class="mact"><button class="btn big" id="tap">Tippen</button><button class="btn pri big" id="ss">${metro.running ? 'Stopp' : 'Start'}</button></div>
      <div class="mst" id="mst" aria-live="polite"></div>
      <div class="card mset"><ul class="list">
        <li class="set"><div class="l">Taktart</div><button class="mts" id="ts" aria-label="Taktart ändern"><span class="num">${ms.num}</span><i></i><span class="num">${ms.den}</span></button></li>
        <li class="set stk"><div class="l">Unterteilung</div><div class="seg" id="sb">${subLabels.map(([v, l]) => `<button data-v="${v}" class="${(v === 'sw' ? ms.swing : !ms.swing && v === ms.sub) ? 'on' : ''}">${l}</button>`).join('')}</div></li>
        <li class="set"><div class="l">Klang</div><select class="inp" id="so">${Object.entries(SOUNDS).map(([k, l]) => `<option value="${k}"${k === ms.sound ? ' selected' : ''}>${l}</option>`).join('')}</select></li>
        <li class="set"><div class="l">Lautstärke</div><input type="range" id="vo" min="0" max="1" step="0.01" value="${ms.volume}" aria-label="Lautstärke"></li>
        <li class="set stk"><div class="l">Vorzähler</div><div class="seg" id="ci">${[[0, 'Aus'], [1, '1 Takt'], [2, '2 Takte']].map(([v, l]) => `<button data-v="${v}" class="${ms.countIn === v ? 'on' : ''}">${l}</button>`).join('')}</div></li>
        <li class="set"><div class="l">Tempo-Trainer<small>Erhöht das Tempo Schritt für Schritt</small></div><button class="sw${ms.trainer.on ? ' on' : ''}" id="trs" role="switch" aria-checked="${ms.trainer.on}" aria-label="Tempo-Trainer"><i></i></button></li>
        ${ms.trainer.on ? `<li class="set mdet"><div class="l">Schritt (BPM)</div>${stepper('trs', (ms.trainer.step > 0 ? '+' : '') + ms.trainer.step)}</li><li class="set mdet"><div class="l">Alle … Takte</div>${stepper('tre', ms.trainer.every)}</li><li class="set mdet"><div class="l">Bis Tempo (BPM)</div>${stepper('trt', ms.trainer.target)}</li>` : ''}
        <li class="set"><div class="l">Stumme Takte<small>Zum Üben des inneren Tempos</small></div><button class="sw${ms.mute.on ? ' on' : ''}" id="mus" role="switch" aria-checked="${ms.mute.on}" aria-label="Stumme Takte"><i></i></button></li>
        ${ms.mute.on ? `<li class="set mdet"><div class="l">Takte spielen</div>${stepper('mup', ms.mute.play)}</li><li class="set mdet"><div class="l">Takte stumm</div>${stepper('mum', ms.mute.mute)}</li>` : ''}
      </ul></div></div>`;
    window.scrollTo(0, sy); header();
  };
  const header = () => {
    const u = unit(), q = ms.bpm * u.q, tm = tempoMarking(q);
    $('#mu').innerHTML = `<b>${u.sym}</b> = ${ms.bpm} <span class="mut">· ${u.word}</span>`;
    $('#bn').innerHTML = `${tm.name} <small>${tm.hi > 900 ? tm.lo + '+' : tm.lo + ' bis ' + tm.hi} ♩</small>`;
    $('#bpm').textContent = ms.bpm; $('#sl').value = ms.bpm;
  };
  const setBpm = v => { v = Math.max(20, Math.min(300, Math.round(v))); ms.bpm = v; metro.bpm = v; persist(); header(); };
  render(); apply();
  // Anzeige und Takt-Zähler
  const setStatus = (txt) => { const e = $('#mst'); if (e) e.textContent = txt; };
  metro.onBeat = (p, inf) => {
    const sp = $$('#bt .mp'), b = sp[p]; if (b) { b.classList.add('lit'); setTimeout(() => b.classList.remove('lit'), 120); }
    const bt = $('#bt'); if (bt) bt.classList.toggle('silent', !!inf.muted); // stummer Takt: Anzeige gedimmt, der Takt läuft sichtbar weiter
    setStatus(inf.counting ? `Vorzähler · Schlag ${p + 1}` : `Takt ${inf.bar + 1} · Schlag ${p + 1}${inf.muted ? ' · stumm' : ''}`);
  };
  metro.onBpm = nb => { $('#bpm') && ($('#bpm').textContent = nb); const u = unit(), tm = tempoMarking(nb * u.q); $('#mu') && ($('#mu').innerHTML = `<b>${u.sym}</b> = ${nb} <span class="mut">· ${u.word}</span>`); $('#bn') && ($('#bn').innerHTML = `${tm.name} <small>${tm.hi > 900 ? tm.lo + '+' : tm.lo + ' bis ' + tm.hi} ♩</small>`); $('#sl') && ($('#sl').value = nb); };
  const sheetSig = () => sheet(`<div class="row"><h3 class="grow" style="color:var(--os-color-text-primary);font-size:20px">Taktart</h3><button class="btn ghost sm" data-close>Schließen</button></div>
    <div class="sigs">${SIGS.map(([n, d]) => `<button class="sig${n === ms.num && d === ms.den ? ' on' : ''}" data-sg="${n}/${d}"><span class="num">${n}</span><i></i><span class="num">${d}</span></button>`).join('')}</div>
    <div class="card" style="margin-top:12px"><ul class="list"><li class="set"><div class="l">Eigene Taktart</div><div class="row" style="gap:8px;flex-wrap:nowrap">${stepper('sn', ms.num)}<b>/</b><div class="seg" id="sd">${[2, 4, 8, 16].map(d => `<button data-d="${d}" class="${ms.den === d ? 'on' : ''}">${d}</button>`).join('')}</div></div></li></ul></div>
    <p class="help" style="margin-top:10px">Bei 6/8, 9/8 und 12/8 zählt das Metronom punktierte Schläge (je drei Achtel), bei 5/8, 7/8 und 11/8 in Gruppen wie 2 + 2 + 3.</p>`, (el, close) => {
    const setSig = (n, d) => { ms.num = n; ms.den = d; ms.groups = null; persist(); close(); render(); apply(); };
    $$('[data-sg]', el).forEach(b => b.onclick = () => { const [n, d] = b.dataset.sg.split('/').map(Number); setSig(n, d); });
    $$('[data-st]', el).forEach(b => b.onclick = () => { const dlt = b.dataset.st.endsWith('+') ? 1 : -1; setSig(Math.max(1, Math.min(24, ms.num + dlt)), ms.den); });
    $$('#sd button', el).forEach(b => b.onclick = () => setSig(ms.num, +b.dataset.d));
  });
  // Halten zum Wiederholen für die Tempo-Tasten
  let hold = null, held = false;
  const startHold = d => { held = false; hold = setTimeout(function rep() { held = true; setBpm(ms.bpm + d); hold = setTimeout(rep, 80); }, 420); };
  const stopHold = () => { clearTimeout(hold); hold = null; };
  main.onpointerdown = e => { const d = e.target.closest('[data-d]'); if (d) startHold(+d.dataset.d); };
  main.onpointerup = main.onpointercancel = main.onpointerleave = stopHold;
  main.onclick = e => {
    const d = e.target.closest('[data-d]'); if (d) { if (!held) setBpm(ms.bpm + +d.dataset.d); held = false; return; }
    const p = e.target.closest('.mp'); if (p) { const i = +p.dataset.p, a = [...accents()]; a[i] = (a[i] + 1) % 4; ms.acc[key()] = a; persist(); apply(); p.className = `mp l${a[i]}`; p.setAttribute('aria-label', `Schlag ${i + 1}, ${ACC_NAMES[a[i]]}`); return; }
    const gg = e.target.closest('[data-g]'); if (gg) { ms.groups = gg.dataset.g.split('+').map(Number); persist(); render(); apply(); return; }
    const sb = e.target.closest('#sb [data-v]'); if (sb) { const v = sb.dataset.v; if (v === 'sw') { ms.swing = true; } else { ms.swing = false; ms.sub = +v; } persist(); apply(); $$('#sb button').forEach(x => x.classList.toggle('on', x.dataset.v === 'sw' ? ms.swing : !ms.swing && +x.dataset.v === ms.sub)); return; }
    const ci = e.target.closest('#ci [data-v]'); if (ci) { ms.countIn = +ci.dataset.v; persist(); apply(); $$('#ci button').forEach(x => x.classList.toggle('on', +x.dataset.v === ms.countIn)); return; }
    if (e.target.closest('#ss')) return toggleRun();
    if (e.target.closest('#tap')) return tap();
    if (e.target.closest('#ts')) return sheetSig();
    if (e.target.closest('#trs')) { ms.trainer.on = !ms.trainer.on; if (ms.trainer.on && ms.trainer.target <= ms.bpm) ms.trainer.target = Math.min(300, ms.bpm + 30); persist(); apply(); render(); return; }
    if (e.target.closest('#mus')) { ms.mute.on = !ms.mute.on; persist(); apply(); render(); return; }
    const st = e.target.closest('[data-st]');
    if (st) { const [id, sg] = [st.dataset.st.slice(0, -1), st.dataset.st.endsWith('+') ? 1 : -1];
      if (id === 'trs') ms.trainer.step = Math.max(-20, Math.min(20, ms.trainer.step + sg)) || sg; if (id === 'tre') ms.trainer.every = Math.max(1, Math.min(32, ms.trainer.every + sg));
      if (id === 'trt') ms.trainer.target = Math.max(20, Math.min(300, ms.trainer.target + sg * 5));
      if (id === 'mup') ms.mute.play = Math.max(1, Math.min(16, ms.mute.play + sg)); if (id === 'mum') ms.mute.mute = Math.max(1, Math.min(16, ms.mute.mute + sg));
      persist(); apply(); render(); return; }
    if (e.target.closest('#bpm')) {
      const b = $('#bpm'), inp = document.createElement('input'); inp.type = 'number'; inp.inputMode = 'numeric'; inp.className = 'bpm num bpmin'; inp.value = ms.bpm; inp.min = 20; inp.max = 300; b.replaceWith(inp); inp.focus(); inp.select();
      const done = ok => { if (ok && inp.value) setBpm(+inp.value); render(); }; inp.onblur = () => done(true); inp.onkeydown = ev => { if (ev.key === 'Enter') { inp.onblur = null; done(true); } if (ev.key === 'Escape') { inp.onblur = null; done(false); } };
    }
  };
  main.oninput = e => { if (e.target.id === 'sl') setBpm(+e.target.value); if (e.target.id === 'vo') { ms.volume = +e.target.value; metro.volume = ms.volume; if (metro.out) metro.out.gain.value = ms.volume; persist(); } };
  main.onchange = e => { if (e.target.id === 'so') { ms.sound = e.target.value; persist(); apply(); ac(); metro.ensureOut(); metro.click(ac().currentTime + .02, 3); } };
  const toggleRun = () => {
    if (metro.running) { metro.stop(); metro.bpm = ms.bpm; keepAwake(false); setStatus(''); header(); } else { ac(); apply(); metro.bpm = ms.bpm; metro.start(); keepAwake(true); }
    $('#ss').textContent = metro.running ? 'Stopp' : 'Start';
  };
  let taps = [];
  const tap = () => {
    const t = performance.now(); taps = taps.filter(x => t - x < 2500); taps.push(t); taps = taps.slice(-6);
    if (taps.length >= 2) { const iv = (taps[taps.length - 1] - taps[0]) / (taps.length - 1); setBpm(60000 / iv); }
  };
  onLeave(() => { stopHold(); metro.onBeat = null; metro.onBar = null; metro.onBpm = null; }); // läuft im Hintergrund weiter, bis Stopp gedrückt wird
}
