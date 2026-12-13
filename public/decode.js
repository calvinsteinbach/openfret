// Dekodieren: Wellenform (100 Spitzenwerte pro Sekunde) und Mono-Signal mit 11025 Hz für die Beat-Erkennung.
export async function decodeTrack(blob) {
  const Ctx = window.OfflineAudioContext || window.webkitOfflineAudioContext, c = new Ctx(1, 1, 44100), data = await blob.arrayBuffer();
  const buf = await new Promise((ok, no) => { const r = c.decodeAudioData(data, ok, no); if (r && r.then) r.then(ok, no); });
  const chs = [...Array(buf.numberOfChannels).keys()].map(k => buf.getChannelData(k)), len = buf.length, per = Math.max(1, Math.floor(buf.sampleRate / 100)), n = Math.ceil(len / per), peaks = new Float32Array(n);
  const q = Math.floor(len / 4), mono = new Float32Array(q); let mx = 0.0001;
  for (let i = 0; i < n; i++) { let m = 0; for (let j = i * per, e = Math.min(len, j + per); j < e; j += 2) { let v = 0; for (const ch of chs) v += Math.abs(ch[j]); v /= chs.length; if (v > m) m = v; } peaks[i] = m; if (m > mx) mx = m; }
  for (let i = 0; i < n; i++) peaks[i] = Math.pow(peaks[i] / mx, 0.75);
  for (let i = 0; i < q; i++) { let v = 0; for (let k = 0; k < 4; k++) for (const ch of chs) v += ch[4 * i + k]; mono[i] = v / (4 * chs.length); }
  return { peaks, mono, sr: buf.sampleRate / 4, buf };
}
