import { compileWasm, download, networkTiming, type NetworkTiming } from "./assets.js";

export type { NetworkTiming } from "./assets.js";

export interface Assets {
  wasmUrl?: string;
  weightsUrl?: string;
  signal?: AbortSignal;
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
  defaults: { wasmUrl: string; weightsUrl?: string; integrity?: string },
  init: (options: { module_or_path: WebAssembly.Module }) => Promise<unknown>,
  create: (bytes: Uint8Array) => T,
) {
  // Once wasm-bindgen starts instantiation it owns the URL. A failed or
  // cancelled download before that point leaves the next attempt free to retry.
  let wasm: { url: string; ready: ReturnType<typeof instantiate> } | undefined;

  async function instantiate(url: string, { module, size, compileStart }: Awaited<ReturnType<typeof compileWasm>>) {
    const instantiateStart = performance.now();
    await init({ module_or_path: module });
    return { url, size, compileStart, instantiateStart, end: performance.now() };
  }

  async function initializeWasm(url: string, options: RequestInit) {
    const response = await download(url, "WASM", options);
    const compiled = await compileWasm(response);
    options.signal?.throwIfAborted();
    const ready = instantiate(response.url, compiled);
    wasm = { url, ready };
    ready.catch(() => { wasm = undefined; });
    return ready;
  }

  async function initialize(options: RequestInit, wasmUrl: string, weightsUrl?: string): Promise<T & { timings: LoadTimings }> {
    const start = performance.now();
    const code = wasm?.ready ?? initializeWasm(wasmUrl, options);
    const data = weightsUrl ? download(weightsUrl, "Weights", { ...options, integrity: defaults.integrity }).then(async response => {
      const bytes = new Uint8Array(await response.arrayBuffer());
      if (!bytes.length) throw new Error("Empty weights");
      return { bytes, url: response.url, weightsMs: performance.now() - start };
    }) : { bytes: new Uint8Array(), url: "", weightsMs: 0 };

    const [runtime, { bytes, url, weightsMs }] = await Promise.all([code, data]);
    options.signal?.throwIfAborted();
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

  // Every hook shares one model. Cancelling a mount releases only its own
  // request. The last subscriber may cancel both downloads before construction.
  type Load = {
    wasmUrl: string;
    weightsUrl?: string;
    result: ReturnType<typeof initialize>;
    controller: AbortController;
    users: number;
    settled: boolean;
  };
  let current: Load | undefined;
  let retry = false;

  return function load({ wasmUrl = defaults.wasmUrl, weightsUrl = defaults.weightsUrl, signal }: Assets = {}): Load["result"] {
    if (signal?.aborted) return Promise.reject(signal.reason);
    if (!wasmUrl || Boolean(weightsUrl) !== Boolean(defaults.weightsUrl)) {
      return Promise.reject(new Error("Unexpected or missing classifier asset URL"));
    }
    if ((wasm && wasm.url !== wasmUrl) ||
        (current && (current.wasmUrl !== wasmUrl || current.weightsUrl !== weightsUrl))) {
      return Promise.reject(new Error("This classifier already uses different assets. Reload to change models."));
    }
    if (!current) {
      const controller = new AbortController();
      const options = { signal: controller.signal, cache: retry ? "reload" : "default" } as const;
      const result = initialize(options, wasmUrl, weightsUrl);
      const request: Load = { wasmUrl, weightsUrl, result, controller, users: 0, settled: false };
      current = request;
      result.then(() => { request.settled = true; }, () => {
        if (current === request) current = undefined;
        retry = true;
        controller.abort();
      });
    }
    const request = current;
    if (request.settled) return request.result;
    request.users++;
    if (!signal) return request.result;
    return new Promise((resolve, reject) => {
      const cancel = () => {
        reject(signal.reason);
        if (--request.users === 0 && !request.settled) {
          request.controller.abort();
          // Let a synchronous React remount start a fresh request.
          if (current === request) current = undefined;
        }
      };
      signal.addEventListener("abort", cancel, { once: true });
      request.result.then(resolve, reject).finally(() => signal.removeEventListener("abort", cancel));
    });
  };
}
