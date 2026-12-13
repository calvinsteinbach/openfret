// Speichertest in echtem Chromium: Altdaten im Format der bisherigen App werden mit der rohen IndexedDB-Schnittstelle
// angelegt (so wie der frühere Code sie geschrieben hat). Dann prüft der Test, dass der neue Speicher sie liest,
// ergänzt, sichert, wieder einspielt und dass alles einen Neustart der Seite übersteht.
import { startBrowser } from './lib/browser.mjs';

const { ev, errors, close, reload } = await startBrowser({ hash: '#/more' });
const fails = [];
const check = (label, ok, extra) => { console.log(ok ? 'ok  ' : 'FEHLT', label, ok ? '' : JSON.stringify(extra)); if (!ok) fails.push(label); };

// 1. Datenbank leeren und im Altformat befüllen (Version 1, Speicher songs und files, ArrayBuffer und alter Blob-Eintrag)
await ev(`(async () => {
  const { storage: st } = await import('./bundle/core.js');
  await st.songs.clear(); await st.files.clear(); st.settings.reset();
  await new Promise((res, rej) => {
    const r = indexedDB.open('openfret', 1); r.onerror = () => rej(r.error);
    r.onsuccess = () => {
      const d = r.result, t = d.transaction(['songs', 'files'], 'readwrite');
      t.objectStore('songs').put({ id: 'alt-1', kind: 'chordpro', text: '{title: Altlied}\\n[C]Hallo', title: 'Altlied', artist: 'X', tracks: ['f-buf'], createdAt: 1, updatedAt: 2,
        loops: [{ id: 'l1', name: 'Loop', a: 1, b: 3, file: 'f-buf' }], deck: { 'f-buf': { bpm: 120, off: 0.25, cues: [null, 4, null, null] } } });
      t.objectStore('files').put({ id: 'f-buf', name: 'a.wav', type: 'audio/wav', size: 4, buf: new Uint8Array([1, 2, 3, 4]).buffer });
      t.objectStore('files').put({ id: 'f-blob', name: 'b.txt', type: 'text/plain', size: 3, blob: new Blob(['xyz'], { type: 'text/plain' }) });
      t.oncomplete = () => { d.close(); res(); }; t.onerror = () => rej(t.error);
    };
  });
  localStorage.setItem('of:settings', JSON.stringify({ theme: 'dark', fontSize: 20, quant: false }));
  return 1;
})()`);
await reload();

// 2. Neuer Code liest Altdaten
const r = await ev(`(async () => {
  const { storage: st } = await import('./bundle/core.js');
  const s = await st.songs.get('alt-1'), f = await st.files.get('f-buf'), g = await st.files.get('f-blob');
  return { song: s, bytes: [...new Uint8Array(await f.blob.arrayBuffer())], ftype: f.type, old: await g.blob.text(), count: await st.files.count(),
    settings: st.settings.get() };
})()`);
check('Altsong gelesen mit Loops und Deck', r.song?.title === 'Altlied' && r.song.loops?.[0]?.b === 3 && r.song.deck?.['f-buf']?.bpm === 120 && r.song.deck['f-buf'].cues[1] === 4, r.song);
check('Datei mit ArrayBuffer wird Blob', JSON.stringify(r.bytes) === '[1,2,3,4]' && r.ftype === 'audio/wav', r);
check('Altdatei mit Blob wird gelesen', r.old === 'xyz' && r.count === 2, r);
check('Einstellungen: gespeicherte über Standard', r.settings.theme === 'dark' && r.settings.fontSize === 20 && r.settings.quant === false && r.settings.a4 === 440, r.settings);

// 3. Schreiben, Sicherung mit Dateien, Löschen, Einspielen
const b = await ev(`(async () => {
  const { storage: st } = await import('./bundle/core.js');
  await st.songs.put({ id: 'neu-1', kind: 'text', text: 'Am F', title: 'Neu' });
  await st.files.put({ id: 'f-neu', name: 'n.mp3', type: 'audio/mpeg', size: 3, blob: new Blob([new Uint8Array([7, 8, 9])], { type: 'audio/mpeg' }) });
  const backup = await st.exportBackup(true), text = await backup.text(), doc = JSON.parse(text);
  await st.songs.clear(); await st.files.clear(); st.settings.reset();
  const res = await st.importBackup(new Blob([text]));
  const back = await st.files.get('f-neu');
  return { doc: { app: doc.app, version: doc.version, songs: doc.songs.length, files: doc.files.map(f => f.id).sort(), theme: doc.settings.theme }, res,
    ids: (await st.songs.all()).map(s => s.id).sort(), bytes: [...new Uint8Array(await back.blob.arrayBuffer())], theme: st.settings.get().theme,
    loop: (await st.songs.get('alt-1')).loops[0].name };
})()`);
check('Sicherung hat das bekannte Format', b.doc.app === 'OpenFret' && b.doc.version === 1 && b.doc.songs === 2 && b.doc.files.join() === 'f-blob,f-buf,f-neu' && b.doc.theme === 'dark', b.doc);
check('Einspielen stellt Songs, Dateien und Einstellungen wieder her', b.res.songs === 2 && b.res.files === 3 && b.ids.join() === 'alt-1,neu-1' && b.bytes.join() === '7,8,9' && b.theme === 'dark' && b.loop === 'Loop', b);

// 4. Fehlerhafte Sicherung ändert nichts
const bad = await ev(`(async () => {
  const { storage: st } = await import('./bundle/core.js'); let msg = '';
  try { await st.importBackup(new Blob([JSON.stringify({ app: 'OpenFret', version: 1, songs: [{ id: 'kaputt' }], files: [{ id: 'f', data: '%%%' }] })])); } catch (e) { msg = e.message; }
  return { msg, ids: (await st.songs.all()).map(s => s.id).sort() };
})()`);
check('Kaputte Sicherung wird abgelehnt, nichts geändert', /beschädigt/.test(bad.msg) && bad.ids.join() === 'alt-1,neu-1', bad);

// 5. Neustart der Seite: Daten sind noch da, App zeigt den Altsong
await reload();
const after = await ev(`(async () => { const { storage: st } = await import('./bundle/core.js'); return { n: (await st.songs.all()).length, f: await st.files.count() }; })()`);
check('Daten überstehen den Neustart', after.n === 2 && after.f === 3, after);

close();
if (errors.length) { console.log('Fehler:', errors); fails.push('JavaScript-Fehler'); }
if (fails.length) { console.log('Gescheitert:', fails); process.exit(1); }
console.log('Speichertest: alles in Ordnung');
process.exit(0);
