import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import holdout from "../apps/ns_language_classifier_eval/holdout.json" with { type: "json" };
import development from "../apps/ns_language_classifier_eval/cases.json" with { type: "json" };

const examples = {
  english: "Hey, are you free?", french: "Bonjour, comment ça va ?", persian: "سلام خوبی؟",
  mixed: "Je suis very tired", ambiguous: "ok", non_linguistic: "😂", shorthand: "gg wp",
  possible_transliteration: "salam khoobi", unsupported: "Hola amigo", unknown: "zqxwvv",
};

function checkChat(predict, expectedCorrect) {
  for (const [label, text] of Object.entries(examples)) {
    assert.equal(predict(text).label, label, text);
  }
  for (const data of [development, holdout]) {
    assert.deepEqual(Object.keys(data).sort(), Object.keys(examples).sort());
    let correct = 0;
    for (const [expected, texts] of Object.entries(data)) {
      for (const text of texts) {
        const { label, votes, words } = predict(text);
        assert.ok(Object.hasOwn(examples, label), text);
        assert.equal(votes.length, 3);
        assert.ok(votes.every(n => Number.isInteger(n) && n >= 0));
        assert.ok(votes.reduce((sum, n) => sum + n, 0) <= words);
        if (label === expected) correct++;
      }
    }
    if (data === holdout) assert.equal(correct, expectedCorrect);
  }
}

const codes = { english: "en", french: "fr", persian: "fa" };
function score(predict) {
  return Object.entries(codes).map(([label, code]) =>
    holdout[label].filter(text => predict(text) === code).length
  );
}

for (const [name, file, expected, chatCorrect] of [
  ["linear", "linear.bin", [31, 29, 32], 112],
  ["lingua", null, [32, 30, 32], 116],
  ["fasttext", "lid.176.ftz", [26, 30, 30], 109],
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
    const { predict, predictChat, timings } = await first;
    assert.equal(requests.length, file ? 2 : 1);
    if (file) assert.equal(requests[1], "/ns-language-classifier/" + file);
    assert.equal(timings.weightsBytes, { linear: 98312, fasttext: 938013, lingua: 0 }[name]);
    assert.ok(timings.wasmBytes > 0);
    checkChat(predictChat, chatCorrect);
    assert.deepEqual(score(predict), expected);
    if (name === "fasttext") {
      checkChat(text => predictChat(text, true), 114);
      assert.deepEqual(score(text => predict(text, true)), [29, 30, 32]);
      assert.equal(predict("Hola mundo, ¿cómo estás?"), "es");
      assert.equal(requests.length, 2);
    }
  });
}
