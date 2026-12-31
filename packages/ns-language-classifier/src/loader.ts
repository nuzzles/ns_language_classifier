import init, { Classifier as WasmClassifier, languages } from "../dist/classifier.js";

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

async function download(url: string, name: string) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${name} download failed (HTTP ${response.status})`);
  if (response.headers.get("content-type")?.startsWith("text/html")) {
    throw new Error(`Expected ${name}, received HTML`);
  }
  return response;
}

// wasm-bindgen shares one instance per module. A new vocabulary can reuse it.
let wasm: { url: string; ready: Promise<unknown> } | undefined;

async function loadWasm(url: string) {
  if (wasm && wasm.url !== url) throw new Error("Use one classifier WASM URL per page");
  if (!wasm) {
    // Passing the response lets wasm-bindgen compile while bytes arrive.
    const ready = download(url, "WASM").then(response => init({ module_or_path: response }));
    wasm = { url, ready };
    ready.catch(() => { wasm = undefined; });
  }
  await wasm.ready;
}

async function initialize(wasmUrl: string, weightsUrl: string): Promise<Classifier> {
  const start = performance.now();
  const code = loadWasm(wasmUrl).then(() => performance.now() - start);
  const data = download(weightsUrl, "Weights").then(async response => {
    const bytes = new Uint8Array(await response.arrayBuffer());
    return { bytes, weightsMs: performance.now() - start };
  });

  const [wasmMs, { bytes, weightsMs }] = await Promise.all([code, data]);
  const beforeInit = performance.now();
  const model = new WasmClassifier(bytes);
  const names = JSON.parse(languages());
  const ready = performance.now();
  return {
    languages: names,
    timings: { wasmMs, weightsMs, initializeMs: ready - beforeInit, totalMs: ready - start },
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
