import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const asset = path => readFile(new URL(import.meta.resolve(path)));

for (const [suffix, name, wasm, file] of [
  ["", "NetspeakClassifierNgram", "classifier", "ngram.bin"],
  ["-linear", "NetspeakClassifierLinear", "linear", "linear.bin"],
  ["-fasttext", "FastTextClassifier", "fasttext", "lid.176.ftz"],
  ["-lingua", "LinguaClassifier", "lingua", null],
]) {
  test(name + " is the only public WASM handle", async () => {
    const pkg = "ns-language-classifier" + suffix;
    const loader = await import(suffix ? pkg : pkg + "/loader");
    assert.equal(typeof loader.loadClassifier, "function");
    const api = await import(pkg + "/wasm");
    assert.deepEqual(Object.keys(api).sort(), [name, "default", "initSync"].sort());
    const Classifier = api[name];
    api.initSync({ module: await asset(pkg + "/" + wasm + "_bg.wasm") });

    const weights = file && await asset(pkg + "-weights/" + file);
    if (weights) assert.throws(() => new Classifier(new Uint8Array()));
    const model = weights ? new Classifier(weights) : new Classifier();
    try {
      if (weights) assert.throws(() => new Classifier(weights), /Weights already initialized/);
      assert.deepEqual(model.predict("Bonjour").label, { kind: "language", value: "french" });
      if (wasm === "classifier") {
        assert.deepEqual(model.languages, ["english", "french", "persian"]);
        assert.equal(model.trigrams("Bonjour", 4).length, 4);
      } else {
        assert.equal("detect" in model, false);
      }
    } finally {
      model.free();
    }
    // Freeing a handle cannot reset the instance's weights.
    if (weights) assert.throws(() => new Classifier(new Uint8Array()), /Weights already initialized/);
  });
}
