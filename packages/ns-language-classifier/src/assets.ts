export interface NetworkTiming {
  /** Request start relative to the start of classifier initialization. */
  startMs: number;
  firstByteMs: number;
  transferMs: number;
  /** Response body size before decompression, excluding headers. */
  encodedBytes: number;
  cached: boolean;
}

// Browser timestamps separate the network from JS scheduling and compilation.
// A cross-origin server must allow timing details with Timing-Allow-Origin.
export function networkTiming(url: string, start: number): NetworkTiming | undefined {
  const entries = performance.getEntriesByName(url, "resource") as PerformanceResourceTiming[];
  const entry = entries.at(-1);
  if (!entry?.responseStart || entry.startTime < start || entry.responseEnd < entry.responseStart) return;
  return {
    startMs: entry.startTime - start,
    firstByteMs: entry.responseStart - entry.startTime,
    transferMs: entry.responseEnd - entry.responseStart,
    encodedBytes: entry.encodedBodySize,
    // A revalidated cache entry can still transfer response headers.
    cached: entry.transferSize < entry.encodedBodySize,
  };
}

export async function download(url: string, name: string, options: RequestInit) {
  const response = await fetch(url, options);
  if (!response.ok) throw new Error(`${name} download failed (HTTP ${response.status})`);
  if (!response.body) throw new Error(`Empty ${name} response`);
  if (response.headers.get("content-type")?.toLowerCase().startsWith("text/html")) {
    throw new Error(`Expected ${name}, received HTML`);
  }
  return response;
}

export async function compileWasm(response: Response) {
  if (!WebAssembly.compileStreaming || response.headers.get("content-type")?.toLowerCase() !== "application/wasm") {
    const bytes = await response.arrayBuffer();
    const compileStart = performance.now();
    const module = await WebAssembly.compile(bytes);
    return { compileStart, module, size: bytes.byteLength };
  }

  // Cross-origin responses can hide Content-Encoding. Only trust an
  // uncompressed, same-origin Content-Length for the decoded file size.
  const compileStart = performance.now();
  const length = response.headers.get("content-length");
  if (response.type === "basic" && length && !response.headers.has("content-encoding")) {
    const module = await WebAssembly.compileStreaming(response);
    return { compileStart, module, size: Number(length) };
  }

  // Count decoded chunks as they reach the compiler, without a second download.
  if (!response.body) throw new Error("Empty WASM response");
  let size = 0;
  const stream = response.body.pipeThrough(new TransformStream({
    transform(chunk, controller) {
      size += chunk.byteLength;
      controller.enqueue(chunk);
    },
  }));
  const module = await WebAssembly.compileStreaming(new Response(stream, { headers: response.headers }));
  return { compileStart, module, size };
}
