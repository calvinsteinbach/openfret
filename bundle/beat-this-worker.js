(function() {
	// src/ai/models/beat-this/postprocess.ts
	/** Nachbearbeitung für Beat This! (beat_this/inference.py, model/postprocessor.py "minimal"). */
	/** Länge eines Abschnitts in Bildern und Rand, der an den Nahtstellen verworfen wird. */
	var CHUNK = 1500;
	/** Anfangsbilder der Abschnitte (split_piece). Der erste und letzte Abschnitt reichen über den Rand hinaus. */
	function chunkStarts(frames) {
		const starts = [];
		for (let s = -6; s < frames - 6; s += 1488) starts.push(s);
		if (frames > 1488) starts[starts.length - 1] = frames - 1494;
		return starts;
	}
	/** Nahe beieinanderliegende Spitzen (Abstand bis width) zu ihrem Mittelwert zusammenfassen. */
	function dedupe(peaks, width = 1) {
		const res = [];
		const first = peaks[0];
		if (first === void 0) return res;
		let p = first;
		let c = 1;
		for (let i = 1; i < peaks.length; i++) {
			const p2 = peaks[i] ?? 0;
			if (p2 - p <= width) {
				c++;
				p += (p2 - p) / c;
			} else {
				res.push(p);
				p = p2;
				c = 1;
			}
		}
		res.push(p);
		return res;
	}
	/** Spitzen der Logits: positiv und größter Wert im Umkreis von drei Bildern, dann zusammengefasst. */
	function pickPeaks(logits) {
		const n = logits.length;
		const out = [];
		for (let t = 0; t < n; t++) {
			const v = logits[t] ?? 0;
			if (v <= 0) continue;
			let isMax = true;
			for (let k = Math.max(0, t - 3); k <= Math.min(n - 1, t + 3); k++) if ((logits[k] ?? 0) > v) {
				isMax = false;
				break;
			}
			if (isMax) out.push(t);
		}
		return dedupe(out);
	}
	/** Aus den Bildpositionen der Spitzen Zeiten machen und jeden Taktanfang auf den nächsten Beat legen. */
	function toBeatGrid(beatFrames, downFrames, fps) {
		const beats = beatFrames.map((f) => f / fps);
		return {
			beats,
			downs: [...new Set(downFrames.map((f) => {
				const t = f / fps;
				let best = 0;
				let bestDistance = 1e9;
				for (let i = 0; i < beats.length; i++) {
					const d = Math.abs((beats[i] ?? 0) - t);
					if (d < bestDistance) {
						bestDistance = d;
						best = i;
					}
				}
				return beats.length ? beats[best] ?? t : t;
			}))]
		};
	}
	// src/core/dsp/fft.ts
	/** Schnelle Fourier-Transformation (Radix 2) – eine gemeinsame Umsetzung für Tonhöhe, Takterkennung und Beat This!. */
	/** Schnelle Fourier-Transformation (Radix 2) an Ort und Stelle. Die Länge muss eine Zweierpotenz sein. */
	function fft(re, im) {
		const n = re.length;
		for (let i = 1, j = 0; i < n; i++) {
			let bit = n >> 1;
			for (; j & bit; bit >>= 1) j ^= bit;
			j ^= bit;
			if (i < j) {
				const tr = re[i] ?? 0;
				re[i] = re[j] ?? 0;
				re[j] = tr;
				const ti = im[i] ?? 0;
				im[i] = im[j] ?? 0;
				im[j] = ti;
			}
		}
		for (let len = 2; len <= n; len <<= 1) {
			const ang = -2 * Math.PI / len;
			const wr = Math.cos(ang);
			const wi = Math.sin(ang);
			const h = len >> 1;
			for (let i = 0; i < n; i += len) {
				let cr = 1;
				let ci = 0;
				for (let k = 0; k < h; k++) {
					const a = i + k;
					const b = a + h;
					const bre = re[b] ?? 0;
					const bim = im[b] ?? 0;
					const tr = bre * cr - bim * ci;
					const ti = bre * ci + bim * cr;
					re[b] = (re[a] ?? 0) - tr;
					im[b] = (im[a] ?? 0) - ti;
					re[a] = (re[a] ?? 0) + tr;
					im[a] = (im[a] ?? 0) + ti;
					const nr = cr * wr - ci * wi;
					ci = cr * wi + ci * wr;
					cr = nr;
				}
			}
		}
	}
	// src/ai/models/beat-this/preprocess.ts
	/**
	* Vorverarbeitung für Beat This!: Log-Mel-Spektrogramm wie im Original (beat_this/preprocessing.py):
	* 22,05 kHz mono, FFT 1024, Hop 441 (50 Bilder pro Sekunde), 128 Mel-Bänder von 30 bis 11000 Hz (Slaney-Skala wie
	* torchaudio mel_scale="slaney", norm=None), log1p(1000 * Betrag).
	*/
	var SAMPLE_RATE = 22050;
	var N_FFT = 1024;
	var F_MAX = 11e3;
	var FSP = 200 / 3;
	var hz2mel = (f) => f >= 1e3 ? 15 + Math.log(f / 1e3) / (Math.log(6.4) / 27) : f / FSP;
	var mel2hz = (m) => m >= 15 ? 1e3 * Math.exp(Math.log(6.4) / 27 * (m - 15)) : m * FSP;
	var at = (a, i) => a[i] ?? 0;
	function melFilterbank() {
		const nf = 513;
		const fb = new Float32Array(nf * 128);
		const mp = [];
		const mmin = hz2mel(30);
		const mmax = hz2mel(F_MAX);
		for (let i = 0; i < 130; i++) mp.push(mel2hz(mmin + (mmax - mmin) * i / 129));
		for (let k = 0; k < nf; k++) {
			const f = SAMPLE_RATE / 2 * k / 512;
			for (let m = 0; m < 128; m++) {
				const down = (f - at(mp, m)) / (at(mp, m + 1) - at(mp, m));
				const up = (at(mp, m + 2) - f) / (at(mp, m + 2) - at(mp, m + 1));
				fb[k * 128 + m] = Math.max(0, Math.min(down, up));
			}
		}
		return fb;
	}
	function logMel(x, onProgress) {
		const pad = N_FFT / 2;
		const len = x.length;
		const frames = 1 + Math.floor(len / 441);
		const nf = 513;
		const p = new Float32Array(len + 2 * pad);
		p.set(x, pad);
		for (let i = 1; i <= pad; i++) {
			p[pad - i] = at(x, Math.min(len - 1, i));
			p[pad + len - 1 + i] = at(x, Math.max(0, len - 1 - i));
		}
		const win = new Float32Array(N_FFT);
		let wsum = 0;
		for (let i = 0; i < N_FFT; i++) {
			win[i] = .5 - .5 * Math.cos(2 * Math.PI * i / N_FFT);
			wsum += at(win, i) * at(win, i);
		}
		const norm = 1 / Math.sqrt(wsum);
		const fb = melFilterbank();
		const lo = (/* @__PURE__ */ new Int32Array(128)).fill(nf);
		const hi = (/* @__PURE__ */ new Int32Array(128)).fill(-1);
		for (let k = 0; k < nf; k++) for (let m = 0; m < 128; m++) if (at(fb, k * 128 + m) > 0) {
			if (k < at(lo, m)) lo[m] = k;
			if (k > at(hi, m)) hi[m] = k;
		}
		const re = new Float32Array(N_FFT);
		const im = new Float32Array(N_FFT);
		const mag = new Float32Array(nf);
		const out = new Float32Array(frames * 128);
		for (let f = 0; f < frames; f++) {
			const s = f * 441;
			for (let i = 0; i < N_FFT; i++) {
				re[i] = at(p, s + i) * at(win, i);
				im[i] = 0;
			}
			fft(re, im);
			for (let k = 0; k < nf; k++) mag[k] = Math.sqrt(at(re, k) * at(re, k) + at(im, k) * at(im, k)) * norm;
			for (let m = 0; m < 128; m++) {
				let v = 0;
				for (let k = at(lo, m); k <= at(hi, m); k++) v += at(mag, k) * at(fb, k * 128 + m);
				out[f * 128 + m] = Math.log1p(1e3 * v);
			}
			if (f % 500 === 0) onProgress?.(f / frames);
		}
		return {
			spect: out,
			frames
		};
	}
	// src/ai/models/beat-this/analyse.ts
	/**
	* Takt und Taktanfänge eines Tracks. pcm: 22,05 kHz mono. Das Netz wird erst nach dem Spektrogramm geladen
	* (loadNetwork), damit die Oberfläche früh Fortschritt sieht. Bricht ab, wenn signal ausgelöst wird.
	*/
	async function analyseWithNetwork(pcm, loadNetwork, onProgress = () => void 0, signal) {
		const { spect, frames } = logMel(pcm, (p) => onProgress("Spektrogramm", p * .1));
		onProgress("Modell laden", .1);
		const network = await loadNetwork();
		const beat = new Float32Array(frames).fill(-1e3);
		const down = new Float32Array(frames).fill(-1e3);
		const starts = chunkStarts(frames);
		for (let ci = starts.length - 1; ci >= 0; ci--) {
			if (signal?.aborted) throw new Error("abgebrochen");
			const st = starts[ci] ?? 0;
			const input = new Float32Array(CHUNK * 128);
			for (let t = 0; t < CHUNK; t++) {
				const src = st + t;
				if (src >= 0 && src < frames) input.set(spect.subarray(src * 128, (src + 1) * 128), t * 128);
			}
			const r = await network.run(input, [
				1,
				CHUNK,
				128
			]);
			for (let t = 6; t < 1494; t++) {
				const dst = st + t;
				if (dst >= 0 && dst < frames) {
					beat[dst] = r.beat[t] ?? 0;
					down[dst] = r.downbeat[t] ?? 0;
				}
			}
			onProgress("Takt erkennen", .1 + .9 * (starts.length - ci) / starts.length);
		}
		return toBeatGrid(pickPeaks(beat), pickPeaks(down), 50);
	}
	// src/ai/workers/beat-this.worker.ts
	/**
	* Web Worker für Beat This!: führt das ONNX-Netz mit ONNX Runtime Web (MIT) aus. Die Laufzeit wird erst hier per
	* importScripts aus dem Ordner ort/ der App geladen, nicht vorab. Vor- und Nachbearbeitung stehen in models/beat-this.
	*/
	var scope = self;
	async function run(msg) {
		importScripts(msg.base + "ort/ort.wasm.min.js");
		ort.env.wasm.wasmPaths = msg.base + "ort/";
		ort.env.wasm.numThreads = 1;
		ort.env.wasm.proxy = false;
		const loadNetwork = async () => {
			const session = await ort.InferenceSession.create(new Uint8Array(msg.model), {
				executionProviders: ["wasm"],
				graphOptimizationLevel: "all"
			});
			return { async run(chunk, shape) {
				const r = await session.run({ spect: new ort.Tensor("float32", chunk, [...shape]) });
				const beat = r["beat"];
				const downbeat = r["downbeat"];
				if (!beat || !downbeat) throw new Error("Unerwartete Netzausgabe");
				return {
					beat: beat.data,
					downbeat: downbeat.data
				};
			} };
		};
		return analyseWithNetwork(msg.pcm, loadNetwork, (stage, p) => scope.postMessage({
			type: "progress",
			stage,
			p
		}));
	}
	scope.onmessage = async (e) => {
		try {
			scope.postMessage({
				type: "done",
				...await run(e.data)
			});
		} catch (err) {
			scope.postMessage({
				type: "error",
				error: String(err?.message ?? err)
			});
		}
	};
})();
