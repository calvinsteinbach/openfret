/**
 * Dekodieren: Wellenform (100 Spitzenwerte pro Sekunde) und Mono-Signal mit einem Viertel der Abtastrate
 * (bei 44,1 kHz also 11025 Hz) für die Beat-Erkennung.
 */
export interface DecodedTrack {
  peaks: Float32Array;
  mono: Float32Array;
  /** Abtastrate von mono */
  sr: number;
  buf: AudioBuffer;
}

/** Der Teil des AudioBuffers, den die Auswertung braucht. */
export interface PcmSource {
  readonly numberOfChannels: number;
  readonly length: number;
  readonly sampleRate: number;
  getChannelData(channel: number): Float32Array;
}

export function summarizePcm(buf: PcmSource): Omit<DecodedTrack, "buf"> {
  const chs = Array.from({ length: buf.numberOfChannels }, (_, k) =>
    buf.getChannelData(k),
  );
  const len = buf.length;
  const per = Math.max(1, Math.floor(buf.sampleRate / 100));
  const n = Math.ceil(len / per);
  const peaks = new Float32Array(n);
  const q = Math.floor(len / 4);
  const mono = new Float32Array(q);
  let mx = 0.0001;
  for (let i = 0; i < n; i++) {
    let m = 0;
    for (let j = i * per, e = Math.min(len, j + per); j < e; j += 2) {
      let v = 0;
      for (const ch of chs) v += Math.abs(ch[j] ?? 0);
      v /= chs.length;
      if (v > m) m = v;
    }
    peaks[i] = m;
    if (m > mx) mx = m;
  }
  for (let i = 0; i < n; i++) peaks[i] = Math.pow((peaks[i] ?? 0) / mx, 0.75);
  for (let i = 0; i < q; i++) {
    let v = 0;
    for (let k = 0; k < 4; k++) for (const ch of chs) v += ch[4 * i + k] ?? 0;
    mono[i] = v / (4 * chs.length);
  }
  return { peaks, mono, sr: buf.sampleRate / 4 };
}

type OfflineContextConstructor = new (
  channels: number,
  length: number,
  sampleRate: number,
) => OfflineAudioContext;

/** Audiodatei mit dem Browser dekodieren und auswerten. */
export async function decodeTrack(blob: Blob): Promise<DecodedTrack> {
  const w = globalThis as {
    OfflineAudioContext?: OfflineContextConstructor;
    webkitOfflineAudioContext?: OfflineContextConstructor;
  };
  const Context = w.OfflineAudioContext ?? w.webkitOfflineAudioContext;
  if (!Context) throw new Error("Audio-Dekodierung wird nicht unterstützt");
  const c = new Context(1, 1, 44100);
  const data = await blob.arrayBuffer();
  const buf = await new Promise<AudioBuffer>((ok, no) => {
    const r = c.decodeAudioData(data, ok, no) as
      Promise<AudioBuffer> | undefined;
    if (r && r.then) r.then(ok, no);
  });
  return { ...summarizePcm(buf), buf };
}
