import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, stat } from "node:fs/promises";
import test from "node:test";
import { loadClassifier } from "ns-language-classifier/loader";
import { createLoader } from "ns-language-classifier/runtime";
import { networkTiming } from "../dist/assets.js";

const weights = new URL(import.meta.resolve("ns-language-classifier-weights/linear.bin"));

test("separates first-byte latency from transfer time and ignores old requests", t => {
  const entry = {
    startTime: 10, responseStart: 18, responseEnd: 30,
    transferSize: 1300, encodedBodySize: 1000, decodedBodySize: 2500,
  };
  t.mock.method(performance, "getEntriesByName", () => [entry]);
  assert.deepEqual(networkTiming("model", 7), {
    startMs: 3, firstByteMs: 8, transferMs: 12, encodedBytes: 1000, cached: false,
  });
  assert.equal(networkTiming("model", 31), undefined);
  entry.transferSize = 0;
  assert.equal(networkTiming("model", 10).cached, true);
  entry.responseStart = 0;
  assert.equal(networkTiming("model", 10), undefined);
});

test("starts both requests before either resolves and shares work across mounts", async t => {
  const requests = [];
  const { promise, resolve } = Promise.withResolvers();
  t.mock.method(globalThis, "fetch", async (url, { integrity }) => {
    requests.push(url);
    await promise;
    if (url === "/ns-language-classifier/linear.bin") {
      const bytes = await readFile(weights);
      assert.equal(integrity, "sha256-" + createHash("sha256").update(bytes).digest("base64"));
      return new Response(bytes);
    }
    return new Response(await readFile(new URL(url)), { headers: { "Content-Type": "application/wasm" } });
  });

  const first = loadClassifier();
  assert.equal(loadClassifier(), first);
  assert.match(requests[0], /classifier_bg\.wasm$/);
  assert.equal(requests[1], "/ns-language-classifier/linear.bin");
  await assert.rejects(loadClassifier({ weightsUrl: "/second.bin" }), /different assets/);
  await assert.rejects(loadClassifier({ wasmUrl: "/second.wasm" }), /different assets/);
  assert.equal(loadClassifier(), first);
  assert.equal(requests.length, 2);
  resolve();
  const model = await first;
  assert.equal(await loadClassifier(), model);
  assert.equal(requests.length, 2);
  const { wasmMs, weightsMs, compileMs, instantiateMs, initializeMs, totalMs } = model.timings;
  assert.ok(compileMs >= 0 && instantiateMs >= 0);
  assert.ok(compileMs + instantiateMs <= wasmMs + 1e-6);
  assert.ok(totalMs >= Math.max(wasmMs, weightsMs));
  assert.ok(initializeMs >= 0 && initializeMs <= totalMs);
});

test("failed downloads and invalid weights leave initialization open for retry", async t => {
  // Use a fresh WASM instance, independent of the successful load above.
  const { default: init, NetspeakClassifierLinear } = await import("../dist/classifier.js?retry");
  const ready = Promise.withResolvers();
  const load = createLoader(
    { wasmUrl: new URL("../dist/classifier_bg.wasm", import.meta.url).href, weightsUrl: "/test.bin" },
    async options => { await init(options); ready.resolve(); },
    bytes => {
      const model = new NetspeakClassifierLinear(bytes);
      return { predict: text => model.predict(text) };
    },
  );
  const assets = { weightsUrl: "https://example.test/weights.bin" };
  const bytes = await readFile(weights);
  let calls = 0;
  let wasmCalls = 0;
  t.mock.method(globalThis, "fetch", async url => {
    if (url.endsWith(".wasm")) {
      wasmCalls++;
      return new Response(await readFile(new URL(url)), { headers: { "Content-Type": "application/wasm" } });
    }
    assert.equal(url, assets.weightsUrl);
    calls++;
    if (calls === 1) {
      await ready.promise;
      return new Response(null, { status: 503 });
    }
    return new Response(calls === 2 ? "invalid" : bytes);
  });
  await assert.rejects(load(assets), /Weights download failed.*503/);
  await assert.rejects(load(assets), /unknown linear model format/);
  const model = await load(assets);
  assert.equal(model.timings.wasmReused, true);
  assert.equal(model.timings.compileMs, 0);
  assert.equal(model.timings.instantiateMs, 0);
  assert.deepEqual(model.predict("Bonjour").label, { kind: "language", value: "french" });
  const wasm = await stat(new URL("../dist/classifier_bg.wasm", import.meta.url));
  assert.equal(model.timings.wasmBytes, wasm.size);
  assert.equal(model.timings.weightsBytes, bytes.byteLength);
  assert.equal(calls, 3);
  assert.equal(wasmCalls, 1);
});

test("the last subscriber can cancel both downloads and immediately retry", async t => {
  const pending = [];
  t.mock.method(globalThis, "fetch", (url, { signal }) => {
    pending.push(signal);
    return new Promise((_, reject) => signal.addEventListener("abort", () => reject(signal.reason)));
  });
  const load = createLoader({ wasmUrl: "/model.wasm", weightsUrl: "/model.bin" }, assert.fail, assert.fail);
  const first = new AbortController();
  const second = new AbortController();
  const a = load({ signal: first.signal });
  const b = load({ signal: second.signal });
  first.abort();
  await assert.rejects(a, { name: "AbortError" });
  assert.equal(pending.length, 2);
  assert.ok(pending.every(s => !s.aborted));
  second.abort();
  assert.ok(pending.every(s => s.aborted));
  const third = new AbortController();
  const c = load({ signal: third.signal });
  assert.equal(pending.length, 4);
  await assert.rejects(b, { name: "AbortError" });
  third.abort();
  await assert.rejects(c, { name: "AbortError" });
  assert.ok(pending.every(s => s.aborted));
});

test("bad responses never initialize a model and retries reload stale cache entries", async t => {
  const wasm = await readFile(new URL("../dist/classifier_bg.wasm", import.meta.url));
  const errors = [
    new Response("index", { headers: { "Content-Type": "Text/HTML; charset=utf-8" } }),
    new Response(new Uint8Array()),
  ];
  const caches = [];
  t.mock.method(globalThis, "fetch", async (url, { cache }) => {
    if (url.endsWith(".wasm")) return new Response(wasm);
    caches.push(cache);
    return errors.shift();
  });
  const load = createLoader({ wasmUrl: "/model.wasm", weightsUrl: "/model.bin" }, async () => {}, assert.fail);
  await assert.rejects(load(), /received HTML/);
  await assert.rejects(load(), /Empty weights/);
  assert.deepEqual(caches, ["default", "reload"]);
});
