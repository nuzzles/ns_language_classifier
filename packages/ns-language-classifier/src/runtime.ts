import { compileWasm, download, networkTiming, type NetworkTiming } from "./assets.js";

export type { NetworkTiming } from "./assets.js";

export interface Assets {
  wasmUrl?: string;
  weightsUrl?: string;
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

/** Each wasm-bindgen module has its own instance and independent cache.
 * Omit weightsUrl for detectors that embed all their data in WASM. */
export function createLoader<T extends object>(
  defaults: Assets & { wasmUrl: string },
  init: (options: { module_or_path: WebAssembly.Module }) => Promise<unknown>,
  create: (bytes: Uint8Array) => T,
) {
  async function initializeWasm(url: string) {
    const response = await download(url, "WASM");
    const { module, size, compileStart } = await compileWasm(response);
    const instantiateStart = performance.now();
    await init({ module_or_path: module });
    return { url: response.url, size, compileStart, instantiateStart, end: performance.now() };
  }

  // wasm-bindgen shares one instance per module. Retrying a failed weights load can reuse it.
  let wasm: { url: string; ready: ReturnType<typeof initializeWasm> } | undefined;

  function loadWasm(url: string) {
    if (wasm && wasm.url !== url) throw new Error("Use one classifier WASM URL per page");
    if (!wasm) {
      const ready = initializeWasm(url);
      wasm = { url, ready };
      ready.catch(() => { wasm = undefined; });
    }
    return wasm.ready;
  }

  async function initialize(wasmUrl: string, weightsUrl?: string): Promise<T & { timings: LoadTimings }> {
    const start = performance.now();
    const code = loadWasm(wasmUrl);
    const data = weightsUrl ? download(weightsUrl, "Weights").then(async response => {
      const bytes = new Uint8Array(await response.arrayBuffer());
      return { bytes, url: response.url, weightsMs: performance.now() - start };
    }) : { bytes: new Uint8Array(), url: "", weightsMs: 0 };

    const [runtime, { bytes, url, weightsMs }] = await Promise.all([code, data]);
    const beforeInit = performance.now();
    const model = create(bytes);
    const ready = performance.now();
    // A retry may share an in-flight or already compiled module. Count only
    // the work that happened during this attempt.
    const elapsed = (timestamp: number) => Math.max(0, timestamp - start);
    const wasmReused = runtime.end <= start;
    return {
      ...model,
      timings: {
        wasmBytes: runtime.size,
        weightsBytes: bytes.byteLength,
        wasmNetwork: wasmReused ? undefined : networkTiming(runtime.url, start),
        weightsNetwork: url ? networkTiming(url, start) : undefined,
        wasmReused,
        compileMs: elapsed(runtime.instantiateStart) - elapsed(runtime.compileStart),
        instantiateMs: elapsed(runtime.end) - elapsed(runtime.instantiateStart),
        wasmMs: elapsed(runtime.end),
        weightsMs,
        initializeMs: ready - beforeInit,
        totalMs: ready - start,
      },
    };
  }

  // Pin the asset pair immediately so concurrent callers cannot race to set weights.
  type Result = ReturnType<typeof initialize>;
  let current: { wasmUrl: string; weightsUrl?: string; result: Result } | undefined;

  return function load({ wasmUrl = defaults.wasmUrl, weightsUrl = defaults.weightsUrl }: Assets = {}): Result {
    if (current) {
      if (current.wasmUrl !== wasmUrl || current.weightsUrl !== weightsUrl) {
        return Promise.reject(new Error("This classifier already uses different assets. Reload to change models."));
      }
      return current.result;
    }

    const result = initialize(wasmUrl, weightsUrl);
    current = { wasmUrl, weightsUrl, result };
    result.catch(() => {
      current = undefined;
    });
    return result;
  };
}
