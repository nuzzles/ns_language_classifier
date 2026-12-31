import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { loadClassifier } from "ns-language-classifier/loader";

test("starts both requests before either resolves and shares work across mounts", async t => {
  const requests = [];
  const { promise, resolve } = Promise.withResolvers();
  t.mock.method(globalThis, "fetch", async url => {
    requests.push(new URL(url).pathname.split("/").pop());
    await promise;
    const type = url.endsWith(".wasm") ? "application/wasm" : "application/octet-stream";
    return new Response(await readFile(new URL(url)), { headers: { "Content-Type": type } });
  });

  const first = loadClassifier();
  assert.equal(loadClassifier(), first);
  assert.deepEqual(requests.sort(), ["classifier_bg.wasm", "ngram.bin"]);
  resolve();
  const model = await first;
  assert.equal(await loadClassifier(), model);
  assert.equal(requests.length, 2);
  const { wasmMs, weightsMs, initializeMs, totalMs } = model.timings;
  assert.ok(totalMs >= Math.max(wasmMs, weightsMs));
  assert.ok(initializeMs >= 0 && initializeMs <= totalMs);
});

test("retries a failed weights download without fetching WASM again", async t => {
  const assets = { weightsUrl: "https://example.test/weights.bin" };
  const bytes = await readFile(new URL("../dist/ngram.bin", import.meta.url));
  let calls = 0;
  let wasmCalls = 0;
  t.mock.method(globalThis, "fetch", async url => {
    if (url.endsWith(".wasm")) {
      wasmCalls++;
      return new Response(await readFile(new URL(url)), { headers: { "Content-Type": "application/wasm" } });
    }
    assert.equal(url, assets.weightsUrl);
    return ++calls === 1 ? new Response(null, { status: 503 }) : new Response(bytes);
  });
  await assert.rejects(loadClassifier(assets), /Weights download failed.*503/);
  const model = await loadClassifier(assets);
  assert.equal(model.predict("Bonjour").label, "french");
  assert.equal(calls, 2);
  assert.ok(wasmCalls <= 1);
});
