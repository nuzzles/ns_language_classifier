import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { decide, languages, loadClassifier } from "ns-language-classifier/loader";

const wasm = await readFile(new URL("../dist/classifier_bg.wasm", import.meta.url));
const weights = await readFile(new URL(import.meta.resolve("ns-language-classifier-weights/linear.bin")));
const assets = {
  wasmUrl: `data:application/wasm;base64,${wasm.toString("base64")}`,
  weightsUrl: `data:application/octet-stream;base64,${weights.toString("base64")}`,
};
const model = await loadClassifier(assets);

test("reports the decoded sizes of both assets", () => {
  assert.equal(model.timings.wasmBytes, wasm.byteLength);
  assert.equal(model.timings.weightsBytes, weights.byteLength);
});

test("the trainer's output ships separately from the WASM binary", async () => {
  const original = new URL("../../../crates/ns_language_classifier_linear/linear.bin", import.meta.url);
  assert.deepEqual(weights, await readFile(original));
  assert.equal(wasm.includes(weights), false);
});

test("a second weights URL cannot replace a ready model", async () => {
  await assert.rejects(loadClassifier({ ...assets, weightsUrl: "data:,invalid" }), /different assets/);
  assert.equal(await loadClassifier(assets), model);
  assert.deepEqual(model.predict("Bonjour").label, { kind: "language", value: "french" });
});

test("WASM and the Rust CLI agree on every evaluation message", async () => {
  const messages = [];
  for (const file of ["cases.json", "holdout.json", "challenge.json", "slang.json", "explicit.json"]) {
    const cases = new URL(`../../../apps/ns_language_classifier_eval/${file}`, import.meta.url);
    messages.push(...Object.values(JSON.parse(await readFile(cases, "utf8"))).flat());
  }
  const output = execFileSync("cargo", ["run", "--locked", "--quiet", "-p", "ns_language_classifier"], {
    input: messages.join("\n") + "\n",
    encoding: "utf8",
  });
  const expected = output.trim().split("\n").map(line => JSON.parse(line));
  const predictions = messages.map(text => model.predict(text));
  assert.deepEqual(predictions, expected);
  assert.deepEqual(languages, model.languages);
  for (const [target, code] of Object.entries({ english: "en", french: "fr", persian: "fa" })) {
    const decisions = execFileSync("cargo", ["run", "--locked", "--quiet", "-p", "ns_language_classifier", "--", "--target", code], {
      input: messages.join("\n") + "\n", encoding: "utf8",
    });
    assert.deepEqual(predictions.map(p => decide(p, target)),
      decisions.trim().split("\n").map(line => JSON.parse(line).decision));
  }
});

test("votes and learned trigram weights follow the language list", () => {
  const french = model.languages.indexOf("french");
  assert.equal(model.predict("Bonjour").votes[french], 1);
  const grams = model.trigrams("Bonjour", 4);
  assert.equal(grams.length, 4);
  assert.equal(grams[3].text, "jou");
  assert.equal(grams[3].weights.length, model.languages.length);
  assert.ok(grams[3].weights.every(Number.isFinite));
  assert.ok(grams[3].weights.some(value => value !== 0));
});
