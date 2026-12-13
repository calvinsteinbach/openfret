// Metronom: die Ansicht. Regeln stehen in metronome/model.js, HTML in metronome/html.js, der Ablauf in metronome/controller.js.
import { ac, Metronome } from './audio.js';
import { meterInfo } from './bundle/core.js';
import { $, $$, keepAwake, main, onLeave, S, save, setTop, sheet } from './ui.js';
import { createController } from './metronome/controller.js';
import { createHoldRepeat } from './metronome/hold-repeat.js';
import { metronomeHtml, pulseLabel, signatureSheetHtml, tempoLines } from './metronome/html.js';
import { accentsOf, groupsOf } from './metronome/model.js';

let engine = null; // der Taktgeber läuft beim Verlassen der Ansicht weiter, bis Stopp gedrückt wird

const setText = (sel, v) => { const e = $(sel); if (e) e.textContent = v; };
const setHtml = (sel, v) => { const e = $(sel); if (e) e.innerHTML = v; };
const markOn = (sel, isOn) => $$(sel + ' button').forEach(b => b.classList.toggle('on', isOn(b.dataset.v)));

export async function viewMetronome() {
  setTop(`<h1>Metronom</h1>`);
  engine = engine || new Metronome();
  const ctl = createController({ engine, load: () => S, save, audioClock: { unlock: ac, now: () => ac().currentTime }, keepAwake, now: () => performance.now() });

  /** Tempo, Schlageinheit und Tempobezeichnung anzeigen (auch für das vom Trainer geänderte Tempo) */
  const showTempo = bpm => {
    const { num, den } = ctl.settings(), lines = tempoLines(bpm, num, den);
    setHtml('#mu', lines.unit); setHtml('#bn', lines.name); setText('#bpm', bpm);
    const slider = $('#sl'); if (slider) slider.value = bpm;
  };
  const render = () => {
    const sy = scrollY, ms = ctl.settings();
    main.innerHTML = metronomeHtml({ ms, groups: groupsOf(ms), accents: accentsOf(ms), groupOptions: meterInfo(ms.num, ms.den).options, running: ctl.running(), again: !!main.querySelector('.metro') });
    window.scrollTo(0, sy); showTempo(ms.bpm);
  };
  const changeBpm = v => showTempo(ctl.dispatch({ type: 'bpm', value: v }).bpm);
  const apply = action => ctl.dispatch(action);
  const applyAndRender = action => { apply(action); render(); };

  // ---- Anzeige vom Taktgeber: leuchtender Schlag und Takt-Zähler ----
  const setStatus = txt => setText('#mst', txt);
  engine.onBeat = (p, info) => {
    const b = $$('#bt .mp')[p]; if (b) { b.classList.add('lit'); setTimeout(() => b.classList.remove('lit'), 120); }
    const bt = $('#bt'); if (bt) bt.classList.toggle('silent', !!info.muted); // stummer Takt: gedimmt, der Takt läuft sichtbar weiter
    setStatus(info.counting ? `Vorzähler · Schlag ${p + 1}` : `Takt ${info.bar + 1} · Schlag ${p + 1}${info.muted ? ' · stumm' : ''}`);
  };
  engine.onBpm = showTempo;

  // ---- Bedienung ----
  const hold = createHoldRepeat({ onStep: d => changeBpm(ctl.settings().bpm + d) });
  const editBpm = () => {
    const button = $('#bpm'), input = document.createElement('input');
    Object.assign(input, { type: 'number', inputMode: 'numeric', className: 'bpm num bpmin', value: ctl.settings().bpm, min: 20, max: 300 });
    button.replaceWith(input); input.focus(); input.select();
    const finish = ok => { if (ok && input.value) changeBpm(+input.value); render(); };
    input.onblur = () => finish(true);
    input.onkeydown = ev => { if (ev.key === 'Enter' || ev.key === 'Escape') { input.onblur = null; finish(ev.key === 'Enter'); } };
  };
  const openSignatureSheet = () => sheet(signatureSheetHtml(ctl.settings()), (el, close) => {
    const choose = action => { apply(action); close(); render(); };
    $$('[data-sg]', el).forEach(b => b.onclick = () => { const [num, den] = b.dataset.sg.split('/').map(Number); choose({ type: 'signature', num, den }); });
    $$('[data-st]', el).forEach(b => b.onclick = () => choose({ type: 'beats', delta: b.dataset.st.endsWith('+') ? 1 : -1 }));
    $$('#sd button', el).forEach(b => b.onclick = () => choose({ type: 'signature', num: ctl.settings().num, den: +b.dataset.d }));
  });
  const cycleAccent = pulse => {
    const i = +pulse.dataset.p; apply({ type: 'accent', index: i });
    const level = ctl.accents()[i]; pulse.className = `mp l${level}`; pulse.setAttribute('aria-label', pulseLabel(i, level));
  };
  const chooseSubdivision = el => {
    const v = el.dataset.v === 'sw' ? 'sw' : +el.dataset.v; apply({ type: 'subdivision', value: v });
    const ms = ctl.settings(); markOn('#sb', x => x === 'sw' ? ms.swing : !ms.swing && +x === ms.sub);
  };
  const chooseCountIn = el => { apply({ type: 'countIn', value: +el.dataset.v }); markOn('#ci', x => +x === ctl.settings().countIn); };
  const toggleRun = () => {
    if (!ctl.toggleRun()) { setStatus(''); showTempo(ctl.settings().bpm); }
    $('#ss').textContent = ctl.running() ? 'Stopp' : 'Start';
  };
  const stepper = el => applyAndRender({ type: 'step', id: el.dataset.st.slice(0, -1), dir: el.dataset.st.endsWith('+') ? 1 : -1 });
  const tapTempo = () => { const bpm = ctl.tap(); if (bpm !== null) showTempo(bpm); };

  // Die erste passende Zeile gewinnt: [Auswahl, Handler(Element)]
  const CLICKS = [
    ['[data-d]', el => { if (!hold.consumeRepeated()) changeBpm(ctl.settings().bpm + +el.dataset.d); }],
    ['.mp', cycleAccent],
    ['[data-g]', el => applyAndRender({ type: 'groups', groups: el.dataset.g.split('+').map(Number) })],
    ['#sb [data-v]', chooseSubdivision],
    ['#ci [data-v]', chooseCountIn],
    ['#ss', toggleRun],
    ['#tap', tapTempo],
    ['#ts', openSignatureSheet],
    ['#trs', () => applyAndRender({ type: 'toggleTrainer' })],
    ['#mus', () => applyAndRender({ type: 'toggleMute' })],
    ['[data-st]', stepper],
    ['#bpm', editBpm],
  ];
  main.onclick = e => { for (const [selector, handler] of CLICKS) { const el = e.target.closest(selector); if (el) return handler(el); } };
  main.onpointerdown = e => { const d = e.target.closest('[data-d]'); if (d) hold.start(+d.dataset.d); };
  main.onpointerup = main.onpointercancel = main.onpointerleave = hold.stop;
  main.oninput = e => { if (e.target.id === 'sl') changeBpm(+e.target.value); if (e.target.id === 'vo') apply({ type: 'volume', value: +e.target.value }); };
  main.onchange = e => { if (e.target.id === 'so') { apply({ type: 'sound', value: e.target.value }); ctl.previewSound(); } };

  render(); ctl.apply();
  onLeave(() => { hold.stop(); engine.onBeat = engine.onBar = engine.onBpm = null; });
}
