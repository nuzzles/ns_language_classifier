import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import holdout from "../apps/ns_language_classifier_eval/holdout.json" with { type: "json" };

const codes = { english: "en", french: "fr", persian: "fa" };
function score(predict) {
  return Object.entries(codes).map(([label, code]) =>
    holdout[label].filter(text => predict(text) === code).length
  );
}

for (const [name, file, expected] of [
  ["linear", "linear.bin", [31, 29, 32]],
  ["lingua", null, [32, 30, 32]],
  ["fasttext", "lid.176.ftz", [26, 30, 30]],
]) {
  test(name + " reproduces native held-out results in WASM", async t => {
    const requests = [];
    const pkg = new URL("../packages/ns-language-classifier-" + name + "/", import.meta.url);
    const { loadClassifier } = await import(new URL("dist/index.js", pkg));
    t.mock.method(globalThis, "fetch", async url => {
      requests.push(url);
      const wasm = url.endsWith(".wasm");
      const path = wasm ? new URL(url) : new URL("../ns-language-classifier-" + name + "-weights/dist/" + file, pkg);
      return new Response(await readFile(path), {
        headers: { "Content-Type": wasm ? "application/wasm" : "application/octet-stream" },
      });
    });
    const first = loadClassifier();
    assert.equal(loadClassifier(), first);
    const { predict, timings } = await first;
    assert.equal(requests.length, file ? 2 : 1);
    if (file) assert.equal(requests[1], "/ns-language-classifier/" + file);
    assert.equal(timings.weightsBytes, { linear: 98312, fasttext: 938013, lingua: 0 }[name]);
    assert.ok(timings.wasmBytes > 0);
    assert.deepEqual(score(predict), expected);
    if (name === "fasttext") {
      assert.deepEqual(score(text => predict(text, true)), [29, 30, 32]);
      assert.equal(predict("Hola mundo, ¿cómo estás?"), "es");
      assert.equal(requests.length, 2);
    }
  });
}
