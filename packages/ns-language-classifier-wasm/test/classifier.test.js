import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { loadClassifier } from "@nuzzles/ns-language-classifier-wasm";

const bytes = await readFile(new URL("../dist/classifier_bg.wasm", import.meta.url));
const model = await loadClassifier(bytes);

test("WASM and the Rust CLI agree on every evaluation message", async () => {
  const cases = new URL("../../../apps/ns_language_classifier_eval/cases.json", import.meta.url);
  const messages = Object.values(JSON.parse(await readFile(cases, "utf8"))).flat();
  const output = execFileSync("cargo", ["run", "--locked", "--quiet", "-p", "ns_language_classifier"], {
    input: messages.join("\n") + "\n",
    encoding: "utf8",
  });
  const expected = output.trim().split("\n").map(line => JSON.parse(line));
  assert.deepEqual(messages.map(text => model.predict(text)), expected);
});

test("votes and trigram counts follow the language list", () => {
  const french = model.languages.indexOf("french");
  assert.equal(model.predict("Bonjour").votes[french], 1);
  const grams = model.trigrams("Bonjour", 4);
  assert.equal(grams.length, 4);
  assert.equal(grams[3].text, "jou");
  assert.ok(grams[3].counts[french] > 0);
});
