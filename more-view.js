// Mehr: Einstellungen, Sicherung, Takt-Erkennung, Lizenzen
import { MODELS, nnDownload, nnHas, nnPersisted, nnRemove } from './nn.js?v=76';
import { exportBackup, files as fileDb, importBackup, songs as songDb, usage } from './store.js?v=76';
import { importSheet } from './songs-view.js?v=76';
import { $, $$, ACCENTS, applyTheme, download, main, pick, reloadSettings, route, S, save, setTop, toast } from './ui.js?v=76';
import { APP_VERSION } from './version.js?v=76';

// ---------- Mehr ----------
export async function viewMore() {
  setTop(`<h1>Mehr</h1>`);
  const nnHaveMore = { final0: await nnHas('final0'), small0: await nnHas('small0') };
  const u = await usage();
  const own = (await songDb.all()).filter(s => !s.deleted);
  const hidden = (await songDb.all()).filter(s => s.deleted).length;
  const fl = { length: await fileDb.count() }; // nur zählen: die Dateien selbst (viele MB) werden hier nicht geladen
  const mb = b => (b / 1048576).toFixed(1).replace('.', ',') + ' MB';
  main.innerHTML = `
    <div class="h2">Darstellung</div>
    <div class="card"><ul class="list">
      <li class="set"><div class="l">Aussehen</div><div class="seg" id="th">${[['system', 'System'], ['light', 'Hell'], ['dark', 'Dunkel']].map(([k, l]) => `<button data-v="${k}" class="${S.theme === k ? 'on' : ''}">${l}</button>`).join('')}</div></li>
      <li class="set"><div class="l">Akzentfarbe</div><div class="accents" id="acc">${ACCENTS.map(([k, c, l]) => `<button data-v="${k}" style="--sw:${c}" class="${(S.accent || 'indigo') === k ? 'on' : ''}" aria-label="${l}" title="${l}"></button>`).join('')}</div></li>
      <li class="set"><div class="l">Instrument</div><div class="seg" id="si">${[['guitar', 'Gitarre'], ['ukulele', 'Ukulele']].map(([k, l]) => `<button data-v="${k}" class="${S.instrument === k ? 'on' : ''}">${l}</button>`).join('')}</div></li>
      <li class="set"><div class="l">Akkordnamen<small>Deutsch: H und B, international: B und Bb</small></div><div class="seg" id="ge"><button data-v="1" class="${S.german ? 'on' : ''}">H</button><button data-v="0" class="${S.german ? '' : 'on'}">B</button></div></li>
      <li class="set"><div class="l">Linkshänder<small>Griffbilder spiegeln</small></div><div class="seg" id="lf"><button data-v="0" class="${S.lefty ? '' : 'on'}">Aus</button><button data-v="1" class="${S.lefty ? 'on' : ''}">An</button></div></li>
      <li class="set"><div class="l">Kammerton A</div><div class="row"><button class="btn sm" data-a4="-1">−</button><span class="num" id="a4">${S.a4} Hz</span><button class="btn sm" data-a4="1">+</button></div></li>
    </ul></div>

    <div class="h2">Takt-Erkennung mit neuronalem Netz</div>
    <div class="card"><ul class="list">${Object.entries(MODELS).map(([k, v]) => `<li class="set"><div class="l">Neuronales Netz: ${v.label}<small id="nns-${k}">Beat This! · ${mb(v.bytes)} · ${v.note}. ${nnHaveMore[k] ? 'Geladen.' : 'Nicht geladen.'}</small></div><button class="btn sm" data-nn="${k}">${nnHaveMore[k] ? 'Löschen' : 'Laden'}</button></li>`).join('')}
      <li class="set stk"><div class="l">Neuronales Netz automatisch nutzen<small>Nimmt das geladene neuronale Netz, wenn ein Track noch kein Grid hat. Sonst die klassische Erkennung.</small></div><div class="seg" id="nnauto"><button data-v="" class="${S.nnModel ? '' : 'on'}">Aus</button>${Object.entries(MODELS).filter(([k]) => nnHaveMore[k]).map(([k, v]) => `<button data-v="${k}" class="${S.nnModel === k ? 'on' : ''}">${v.label}</button>`).join('')}</div></li></ul>
      <p class="help" id="nnp" style="padding:0 16px 4px"></p>
      <p class="help" style="padding:0 16px 12px">Optionaler Download einer Modelldatei von huggingface.co (MIT-Lizenz, Foscarin, Schlüter, Widmer 2024). Die Erkennung läuft danach auf dem Gerät, es werden keine Daten von dir gesendet. Gespeichert wird die Datei im Speicher der App.</p></div>
    <div class="h2">Sammlung</div>
    <div class="card"><ul class="list">
      <li class="set"><div class="l">Eigene Songs<small>${own.length} ${own.length === 1 ? 'Song' : 'Songs'}, ${fl.length} ${fl.length === 1 ? 'Datei' : 'Dateien'}${u ? `, belegt ${mb(u.usage || 0)}` : ''}</small></div><button class="btn sm" id="imp">Importieren</button></li>
      ${hidden ? `<li class="set"><div class="l">Ausgeblendete Startsongs<small>${hidden} ausgeblendet</small></div><button class="btn sm" id="unh">Wieder zeigen</button></li>` : ''}
    </ul></div>

    <div class="h2">Sicherung</div>
    <div class="card"><ul class="list">
      <li class="set"><div class="l">Sichern ohne Dateien<small>Songs, Texte und Einstellungen. Klein.</small></div><button class="btn sm" id="ex1">Sichern</button></li>
      <li class="set"><div class="l">Sichern mit Dateien<small>Auch PDFs, Bilder und Backing Tracks. Kann groß werden.</small></div><button class="btn sm" id="ex2">Sichern</button></li>
      <li class="set"><div class="l">Sicherung einspielen</div><button class="btn sm" id="im">Einspielen</button></li>
    </ul></div>
    <p class="help" style="margin:8px 2px 0">Alles liegt nur auf diesem Gerät im Speicher der App. Wer die App vom Home-Bildschirm löscht oder das Handy wechselt, braucht eine Sicherung.</p>

    <div class="h2">Quellen und Lizenzen</div>
    <div class="card" style="padding:14px">
      <p class="help" style="margin:0 0 6px">Teil von OpenSuite. Keine Werbung, kein Abo, kein Konto, kein Server.</p>
      <p class="help" style="margin:0">Akkorddaten: <a href="https://github.com/tombatossals/chords-db" target="_blank" rel="noopener">chords-db</a> von David Rubert, MIT-Lizenz. Startsongs: gemeinfreie Lieder, Akkorde und Tabs für OpenFret geschrieben.</p>
    </div>
    <div class="h2">Zurücksetzen</div>
    <div class="card"><ul class="list"><li class="set"><div class="l">Alle eigenen Songs und Dateien löschen</div><button class="btn sm danger" id="wipe">Löschen</button></li></ul></div>
    <div class="h2">Lizenzen und Quellen</div>
    <div class="card"><ul class="list lic">
      <li><b>OpenFret</b><span>Code unter der PolyForm Noncommercial License 1.0.0, öffentlich auf <a href="https://github.com/calvinsteinbach/openfret" target="_blank" rel="noopener">GitHub</a>.</span></li>
      <li><b>Gitarrentöne</b><span>Aufnahmen einer Akustikgitarre der University of Iowa Electronic Music Studios (Musical Instrument Samples), frei nutzbar, bereitgestellt über tonejs-instruments.</span></li>
      <li><b>Akkordgriffe</b><span>chords-db von David Rubert, MIT-Lizenz.</span></li>
      <li><b>Neuronales Netz</b><span>Beat This! von Foscarin, Schlüter und Widmer (JKU Linz, 2024), MIT-Lizenz. ONNX-Export von OpenMIRLab, ausgeführt mit ONNX Runtime Web (MIT).</span></li>
      <li><b>PDF-Anzeige</b><span>pdf.js von Mozilla, Apache-Lizenz 2.0.</span></li>
      <li><b>Startsongs</b><span>Gemeinfreie Texte und Melodien, Akkorde und Tabs für OpenFret geschrieben.</span></li>
    </ul></div>
    <footer class="about"><svg class="alogo" viewBox="52 52 408 408" aria-hidden="true"><defs><clipPath id="ofHole"><circle cx="256" cy="256" r="125"/></clipPath></defs><circle class="dk" cx="256" cy="256" r="196" fill="none" stroke-width="10"/><circle class="dk" cx="256" cy="256" r="140" fill="none" stroke-width="30"/><rect class="gz" x="193.5" y="131" width="5" height="250" clip-path="url(#ofHole)"/><rect class="gz" x="217.5" y="131" width="5" height="250" clip-path="url(#ofHole)"/><rect class="gz" x="241.5" y="131" width="5" height="250" clip-path="url(#ofHole)"/><rect class="gz" x="265.5" y="131" width="5" height="250" clip-path="url(#ofHole)"/><rect class="gz" x="289.5" y="131" width="5" height="250" clip-path="url(#ofHole)"/><rect class="gz" x="313.5" y="131" width="5" height="250" clip-path="url(#ofHole)"/></svg><div><b>OpenFret</b><span>frets. not subscriptions</span><small><span id="appVer">Version ${APP_VERSION}</span> · von Calvin Steinbach</small></div></footer>`;
  const segSet = (sel, fn) => { $(sel).onclick = e => { const b = e.target.closest('[data-v]'); if (!b) return; $$(sel + ' button').forEach(x => x.classList.toggle('on', x === b)); fn(b.dataset.v); }; };
  segSet('#th', v => { save({ theme: v }); applyTheme(); });
  segSet('#si', v => save({ instrument: v }));
  segSet('#acc', v => { save({ accent: v }); applyTheme(); });
  segSet('#ge', v => save({ german: v === '1' }));
  segSet('#lf', v => save({ lefty: v === '1' }));
  main.onclick = e => { const b = e.target.closest('[data-a4]'); if (!b) return; save({ a4: Math.max(415, Math.min(466, S.a4 + +b.dataset.a4)) }); $('#a4').textContent = S.a4 + ' Hz'; };
  $('#imp').onclick = () => importSheet();
  nnPersisted().then(pp => { const e = $('#nnp'); if (e) e.innerHTML = pp ? 'Speicher: <b>dauerhaft</b>, heruntergeladene neuronale Netze bleiben erhalten.' : 'Speicher: nicht garantiert. iOS kann Daten von Webseiten nach längerer Nichtbenutzung löschen. Füge OpenFret zum Home-Bildschirm hinzu, dann bleibt alles erhalten.'; });
  $$('[data-nn]').forEach(btn => btn.onclick = async () => {
    const id = btn.dataset.nn, st = $('#nns-' + id);
    if (nnHaveMore[id]) { if (!confirm(`Beat This! ${MODELS[id].label} vom Gerät löschen?`)) return; await nnRemove(id); if (S.nnModel === id) save({ nnModel: '' }); return route(); }
    btn.disabled = true;
    try { await nnDownload(id, p => { st.textContent = `Lade … ${Math.round(p * 100)} %`; }); save({ nnModel: S.nnModel || id }); toast('Neuronales Netz geladen'); route(); }
    catch (e) { btn.disabled = false; st.textContent = 'Download fehlgeschlagen: ' + e.message; }
  });
  if ($('#nnauto')) $('#nnauto').onclick = e => { const b = e.target.closest('[data-v]'); if (!b) return; save({ nnModel: b.dataset.v }); $$('#nnauto button').forEach(x => x.classList.toggle('on', x === b)); };
  if ($('#unh')) $('#unh').onclick = async () => { for (const s of await songDb.all()) if (s.deleted) await songDb.del(s.id); route(); };
  const stamp = () => new Date().toISOString().slice(0, 10);
  $('#ex1').onclick = async () => { download(await exportBackup(false), `OpenFret-Sicherung-${stamp()}.json`); save({ lastBackup: Date.now() }); };
  $('#ex2').onclick = async () => { toast('Sicherung wird erstellt …'); download(await exportBackup(true), `OpenFret-Sicherung-mit-Dateien-${stamp()}.json`); save({ lastBackup: Date.now() }); };
  $('#im').onclick = async () => {
    const [f] = await pick({ accept: '.json,application/json' }); if (!f) return;
    try { const r = await importBackup(f); reloadSettings(); applyTheme(); toast(`${r.songs} Songs und ${r.files} Dateien eingespielt.`); route(); }
    catch (e) { toast('Einspielen fehlgeschlagen: ' + e.message, 4000); }
  };
  $('#wipe').onclick = async () => { if (!confirm('Wirklich alle eigenen Songs, Dateien und Änderungen löschen? Das geht nicht rückgängig.')) return; await songDb.clear(); await fileDb.clear(); toast('Gelöscht.'); route(); };
}
