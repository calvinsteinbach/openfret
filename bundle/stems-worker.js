(function() {
	// src/ai/models/demucs/catalog.ts
	/** Die vier Spuren des Modells in der Reihenfolge seiner Ausgabe. */
	var STEM_NAMES = [
		"drums",
		"bass",
		"other",
		"vocals"
	];
	/** Länge eines Abschnitts in Samples (7,8 s), fest im Modell. */
	var SEGMENT = 343980;
	/** Spektrogramm: Fenstergröße, Schritt, Frequenzbins (ohne Nyquist) und Zeitschritte pro Abschnitt. */
	var NFFT = 4096;
	var HOP = 1024;
	var BINS = 2048;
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
	// src/ai/models/demucs/stft.ts
	/**
	* Kurzzeit-Fourier-Transformation wie torch.stft/istft im Aufbau von HTDemucs (Hann-Fenster, normalisiert mit 1/√n_fft,
	* zentriert mit Spiegelrand) und die Umrechnung in das komplexe Spektrogramm als Kanäle ("CaC": Real- und Imaginärteil).
	*/
	/** Periodisches Hann-Fenster (wie torch.hann_window). */
	var WINDOW = (() => {
		const w = new Float32Array(NFFT);
		for (let i = 0; i < NFFT; i++) w[i] = .5 - .5 * Math.cos(2 * Math.PI * i / NFFT);
		return w;
	})();
	var NORM = 1 / Math.sqrt(NFFT);
	var INV_NORM = 1 / Math.sqrt(NFFT);
	/** Spiegelrand wie torch reflect (ohne den Randwert zu wiederholen). */
	function reflect(i, n) {
		const period = 2 * (n - 1);
		let k = (i % period + period) % period;
		if (k >= n) k = period - k;
		return k;
	}
	/** Signal mit Spiegelrand auffüllen: left Samples davor, right danach. */
	function padReflect(x, left, right) {
		const out = new Float32Array(left + x.length + right);
		for (let i = 0; i < out.length; i++) out[i] = x[reflect(i - left, x.length)] ?? 0;
		return out;
	}
	/** Geometrie der Abschnitte: Auffüllung, Länge des aufgefüllten Signals. */
	var PAD = HOP / 2 * 3;
	var LE = Math.ceil(SEGMENT / HOP);
	/**
	* Spektrogramm eines Abschnitts (zwei Kanäle à SEGMENT Samples) im Eingabeformat des Netzes:
	* [4 Kanäle: L.re, L.im, R.re, R.im][BINS][FRAMES], zeilenweise.
	*/
	function spectrogram(left, right) {
		const out = new Float32Array(4 * BINS * 336);
		const re = new Float32Array(NFFT);
		const im = new Float32Array(NFFT);
		[left, right].forEach((ch, c) => {
			const padded = padReflect(padReflect(ch, PAD, PAD + LE * HOP - ch.length), NFFT / 2, NFFT / 2);
			for (let f = 0; f < 336; f++) {
				const start = (f + 2) * HOP;
				for (let i = 0; i < NFFT; i++) {
					re[i] = (padded[start + i] ?? 0) * (WINDOW[i] ?? 0);
					im[i] = 0;
				}
				fft(re, im);
				for (let k = 0; k < BINS; k++) {
					out[(c * 2 * BINS + k) * 336 + f] = (re[k] ?? 0) * NORM;
					out[((c * 2 + 1) * BINS + k) * 336 + f] = (im[k] ?? 0) * NORM;
				}
			}
		});
		return out;
	}
	/**
	* Umkehrung: ein Spektrogramm einer Quelle ([4][BINS][FRAMES], Beginn bei offset im Array) wird zu zwei Kanälen à SEGMENT Samples.
	* Ergebnis wird auf out[0] und out[1] aufaddiert.
	*/
	function addInverse(spec, offset, out) {
		const frames = 340;
		const total = 339 * HOP + NFFT;
		const re = new Float32Array(NFFT);
		const im = new Float32Array(NFFT);
		for (let c = 0; c < 2; c++) {
			const acc = new Float32Array(total);
			const env = new Float32Array(total);
			for (let f = 0; f < frames; f++) {
				const t = f - 2;
				re.fill(0);
				im.fill(0);
				if (t >= 0 && t < 336) for (let k = 0; k < BINS; k++) {
					const a = spec[offset + (c * 2 * 2048 + k) * 336 + t] ?? 0;
					const b = spec[offset + ((c * 2 + 1) * 2048 + k) * 336 + t] ?? 0;
					re[k] = a;
					im[k] = -b;
					if (k > 0) {
						re[NFFT - k] = a;
						im[NFFT - k] = b;
					}
				}
				fft(re, im);
				const base = f * HOP;
				for (let i = 0; i < NFFT; i++) {
					const w = WINDOW[i] ?? 0;
					acc[base + i] = (acc[base + i] ?? 0) + (re[i] ?? 0) * INV_NORM * w;
					env[base + i] = (env[base + i] ?? 0) + w * w;
				}
			}
			const dst = out[c];
			if (!dst) continue;
			for (let i = 0; i < SEGMENT; i++) {
				const j = NFFT / 2 + PAD + i;
				const e = env[j] ?? 0;
				dst[i] = (dst[i] ?? 0) + (e > 1e-11 ? (acc[j] ?? 0) / e : 0);
			}
		}
	}
	// src/ai/models/demucs/separate.ts
	/**
	* Trennung eines Stücks in Spuren mit HTDemucs: in überlappende Abschnitte teilen, je Abschnitt das Netz
	* (Wellenform und Spektrogramm hinein, Spektrogramm- und Zeitanteil heraus), Spektrogramm zurückrechnen, Anteile addieren
	* und die Abschnitte mit dreieckiger Gewichtung zusammenfügen (wie apply_model im Original, Überlappung 25 %).
	*/
	var STRIDE = Math.floor(.75 * SEGMENT);
	/** Anfänge der Abschnitte für ein Stück der Länge length (Samples). */
	function segmentStarts(length) {
		const starts = [];
		for (let s = 0; s < length; s += STRIDE) starts.push(s);
		return starts;
	}
	/** Dreiecksgewicht über einen Abschnitt, Maximum 1 (wie in demucs.apply). */
	var WEIGHT = (() => {
		const w = new Float32Array(SEGMENT);
		const half = Math.floor(SEGMENT / 2);
		for (let i = 0; i < half; i++) w[i] = i + 1;
		for (let i = half; i < SEGMENT; i++) w[i] = SEGMENT - i;
		const max = Math.max(half, SEGMENT - half);
		for (let i = 0; i < SEGMENT; i++) w[i] = (w[i] ?? 0) / max;
		return w;
	})();
	/**
	* left und right: Stereosignal bei 44,1 kHz. Liefert vier Stereospuren gleicher Länge.
	* Das Signal wird wie im Original auf Mittelwert 0 und Standardabweichung 1 gebracht und danach zurückgerechnet.
	*/
	async function separate(left, right, network, onProgress = () => void 0, signal) {
		const n = left.length;
		let sum = 0;
		for (let i = 0; i < n; i++) sum += ((left[i] ?? 0) + (right[i] ?? 0)) / 2;
		const mean = n ? sum / n : 0;
		let sq = 0;
		for (let i = 0; i < n; i++) {
			const d = ((left[i] ?? 0) + (right[i] ?? 0)) / 2 - mean;
			sq += d * d;
		}
		const std = Math.sqrt(sq / Math.max(1, n - 1)) || 1;
		const out = Object.fromEntries(STEM_NAMES.map((s) => [s, [new Float32Array(n), new Float32Array(n)]]));
		const weightSum = new Float32Array(n);
		const starts = segmentStarts(n);
		const wave = new Float32Array(2 * SEGMENT);
		const bucket = [new Float32Array(SEGMENT), new Float32Array(SEGMENT)];
		for (let ci = 0; ci < starts.length; ci++) {
			if (signal?.aborted) throw new Error("abgebrochen");
			const start = starts[ci] ?? 0;
			const len = Math.min(SEGMENT, n - start);
			wave.fill(0);
			for (let i = 0; i < len; i++) {
				wave[i] = ((left[start + i] ?? 0) - mean) / std;
				wave[SEGMENT + i] = ((right[start + i] ?? 0) - mean) / std;
			}
			const spec = spectrogram(wave.subarray(0, SEGMENT), wave.subarray(SEGMENT));
			const r = await network.run(wave, spec);
			const perSource = 4 * BINS * 336;
			const specOut = floatView(r.spec);
			for (let s = 0; s < STEM_NAMES.length; s++) {
				bucket[0].fill(0);
				bucket[1].fill(0);
				addInverse(specOut, s * perSource, bucket);
				const time = r.time;
				const dst = out[STEM_NAMES[s]];
				for (let i = 0; i < len; i++) {
					const w = WEIGHT[i] ?? 0;
					dst[0][start + i] = (dst[0][start + i] ?? 0) + w * ((bucket[0][i] ?? 0) + (time[s * 2 * 343980 + i] ?? 0));
					dst[1][start + i] = (dst[1][start + i] ?? 0) + w * ((bucket[1][i] ?? 0) + (time[(s * 2 + 1) * 343980 + i] ?? 0));
				}
			}
			for (let i = 0; i < len; i++) weightSum[start + i] = (weightSum[start + i] ?? 0) + (WEIGHT[i] ?? 0);
			onProgress((ci + 1) / starts.length);
		}
		for (const s of STEM_NAMES) for (const ch of out[s]) for (let i = 0; i < n; i++) ch[i] = (ch[i] ?? 0) / (weightSum[i] || 1) * std + mean;
		return out;
	}
	var floatView = (a) => a instanceof Float32Array ? a : Float32Array.from(a);
	// src/ai/workers/stems.worker.ts
	/**
	* Web Worker für die Spurtrennung (HTDemucs): führt das ONNX-Netz mit ONNX Runtime Web (MIT) aus. Die Laufzeit wird erst hier
	* per importScripts aus dem Ordner ort/ der App geladen. Vor- und Nachbearbeitung stehen in models/demucs.
	*/
	var scope = self;
	async function run(msg) {
		importScripts(msg.base + "ort/ort.wasm.min.js");
		ort.env.wasm.wasmPaths = msg.base + "ort/";
		ort.env.wasm.numThreads = msg.threads;
		ort.env.wasm.proxy = false;
		scope.postMessage({
			type: "progress",
			stage: "Modell laden",
			p: 0
		});
		const session = await ort.InferenceSession.create(new Uint8Array(msg.model), {
			executionProviders: ["wasm"],
			graphOptimizationLevel: "basic"
		});
		return separate(msg.left, msg.right, { async run(wave, spec) {
			const r = await session.run({
				input: new ort.Tensor("float32", wave, [
					1,
					2,
					SEGMENT
				]),
				x: new ort.Tensor("float32", spec, [
					1,
					4,
					2048,
					336
				])
			});
			const out = r["output"];
			const time = r["add_67"];
			if (!out || !time) throw new Error("Unerwartete Netzausgabe");
			return {
				spec: out.data,
				time: time.data
			};
		} }, (p) => scope.postMessage({
			type: "progress",
			stage: "Spuren trennen",
			p
		}));
	}
	scope.onmessage = async (e) => {
		try {
			const stems = await run(e.data);
			const buffers = Object.values(stems).flatMap((ch) => ch.map((a) => a.buffer));
			scope.postMessage({
				type: "done",
				stems
			}, buffers);
		} catch (err) {
			scope.postMessage({
				type: "error",
				error: String(err?.message ?? err)
			});
		}
	};
})();
