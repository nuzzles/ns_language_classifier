import init, { Classifier as WasmClassifier, languages } from "../dist/classifier.js";
import { compileWasm, download, networkTiming, type NetworkTiming } from "./assets.js";

export type { NetworkTiming } from "./assets.js";

export interface Assets {
  wasmUrl?: string;
  weightsUrl?: string;
}

export interface Prediction {
  label: string;
  /** One count per language, in the order of Classifier.languages. */
  votes: number[];
  /** Includes words that abstained. */
  words: number;
}

export interface Trigram {
  text: string;
  counts: number[];
}

export interface LoadTimings {
  /** File sizes after HTTP decompression, even when served from cache. */
  wasmBytes: number;
  weightsBytes: number;
  /** Unavailable when the browser hides resource timing details. */
  wasmNetwork?: NetworkTiming;
  weightsNetwork?: NetworkTiming;
  /** Compilation can overlap the WASM transfer. */
  compileMs: number;
  instantiateMs: number;
  wasmReused: boolean;
  /** Includes streaming compilation and instantiation. */
  wasmMs: number;
  weightsMs: number;
  /** Copying and validating the archive once both assets are ready. */
  initializeMs: number;
  /** Wall time. The WASM and weights requests overlap. */
  totalMs: number;
}

export interface Classifier {
  languages: string[];
  timings: LoadTimings;
  predict(text: string): Prediction;
  trigrams(text: string, limit?: number): Trigram[];
}

async function initializeWasm(url: string) {
  const response = await download(url, "WASM");
  const { module, size, compileStart } = await compileWasm(response);
  const instantiateStart = performance.now();
  await init({ module_or_path: module });
  return { url: response.url, size, compileStart, instantiateStart, end: performance.now() };
}

// wasm-bindgen shares one instance per module. A new vocabulary can reuse it.
let wasm: { url: string; ready: ReturnType<typeof initializeWasm> } | undefined;

async function loadWasm(url: string) {
  if (wasm && wasm.url !== url) throw new Error("Use one classifier WASM URL per page");
  if (!wasm) {
    const ready = initializeWasm(url);
    wasm = { url, ready };
    ready.catch(() => { wasm = undefined; });
  }
  return wasm.ready;
}

async function initialize(wasmUrl: string, weightsUrl: string): Promise<Classifier> {
  const start = performance.now();
  const code = loadWasm(wasmUrl);
  const data = download(weightsUrl, "Weights").then(async response => {
    const bytes = new Uint8Array(await response.arrayBuffer());
    return { bytes, url: response.url, weightsMs: performance.now() - start };
  });

  const [runtime, { bytes, url, weightsMs }] = await Promise.all([code, data]);
  const names = JSON.parse(languages());
  const beforeInit = performance.now();
  const model = new WasmClassifier(bytes);
  const ready = performance.now();
  // A retry may share an in-flight or already compiled module. Count only
  // the work that happened during this attempt.
  const elapsed = (timestamp: number) => Math.max(0, timestamp - start);
  const wasmReused = runtime.end <= start;
  return {
    languages: names,
    timings: {
      wasmBytes: runtime.size,
      weightsBytes: bytes.byteLength,
      wasmNetwork: wasmReused ? undefined : networkTiming(runtime.url, start),
      weightsNetwork: networkTiming(url, start),
      wasmReused,
      compileMs: elapsed(runtime.instantiateStart) - elapsed(runtime.compileStart),
      instantiateMs: elapsed(runtime.end) - elapsed(runtime.instantiateStart),
      wasmMs: elapsed(runtime.end),
      weightsMs,
      initializeMs: ready - beforeInit,
      totalMs: ready - start,
    },
    predict: text => JSON.parse(model.predict(text)),
    trigrams: (text, limit = 16) => JSON.parse(model.trigrams(text, limit)),
  };
}

// Share in-flight work across React mounts. Keep only the last model cached.
let current: { wasmUrl: string; weightsUrl: string; result: Promise<Classifier> } | undefined;

export function loadClassifier({
  wasmUrl = new URL("./classifier_bg.wasm", import.meta.url).href,
  weightsUrl = new URL("./ngram.bin", import.meta.url).href,
}: Assets = {}): Promise<Classifier> {
  if (current?.wasmUrl === wasmUrl && current.weightsUrl === weightsUrl) return current.result;

  const result = initialize(wasmUrl, weightsUrl);
  current = { wasmUrl, weightsUrl, result };
  result.catch(() => {
    if (current?.result === result) current = undefined;
  });
  return result;
}
