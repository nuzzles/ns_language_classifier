import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import test from "node:test";
import { brotliCompressSync } from "node:zlib";
import { budgets } from "../apps/ns-language-classifier-playground/src/budgets.ts";
import challenge from "../apps/ns_language_classifier_eval/challenge.json" with { type: "json" };
import slang from "../apps/ns_language_classifier_eval/slang.json" with { type: "json" };
import explicit from "../apps/ns_language_classifier_eval/explicit.json" with { type: "json" };
import holdout from "../apps/ns_language_classifier_eval/holdout.json" with { type: "json" };
import development from "../apps/ns_language_classifier_eval/cases.json" with { type: "json" };

import labels from "../apps/ns_language_classifier_eval/labels.json" with { type: "json" };

const examples = {
  english: "Hey, are you free?", french: "Bonjour, comment ça va ?", persian: "سلام خوبی؟",
  mixed: "Je suis very tired", ambiguous: "ok", non_linguistic: "😂", shorthand: "gg wp",
  possible_transliteration: "salam khoobi", unsupported: "Hola amigo", unknown: "zqxwvv",
};

// These deliberately repetitive templates exercise one failure mode.
// Keep them out of the evaluation scores and all training inputs.
function checkSwitches(predict) {
  function check(words, short, long) {
    for (const word of words.split(" ")) {
      for (const phrase of short.concat(long)) {
        const text = word + " " + phrase;
        assert.deepEqual(predict(text).label, labels.mixed, text);
      }
      for (const phrase of long) {
        const text = phrase + " " + word;
        assert.deepEqual(predict(text).label, labels.mixed, text);
      }
    }
  }
  check("regarde reviens écoute attends arrête avance demain maintenant dépêche ensemble",
    ["take my spot", "are you still online", "I have a new headset", "I will be there in a second"],
    ["we can still play the game together after dinner", "they want to open a new shop in town",
      "can you ask your friends to join the party", "we could all meet up in the next room"]);
  check("ready please listen wait stop hurry tomorrow later friend together",
    ["prends ma place", "tu es toujours là", "je cherche une autre salle", "je vais te retrouver dans le prochain salon"],
    ["on va chercher une autre partie avec nos amis", "elle va prendre son livre et sortir de la maison",
      "vous allez jouer avec nous dans la grande salle", "on pourra se retrouver pour manger ensemble ce soir"]);
}

function checkFinglish(predict) {
  for (const text of ["chetori", "ch khbr", "gg wp dadash", "salaaaam khoooobi"]) {
    assert.deepEqual(predict(text).label, labels.possible_transliteration, text);
  }
  for (const text of [
    "koskesh", "kosekesh", "kiram", "kiram to koset", "madarjende", "kooni", "pedarsag",
    "ridam", "goh nakhor", "khafe sho", "khafesho", "bishoor", "oskol",
  ]) {
    assert.deepEqual(predict(text).label, labels.possible_transliteration, text);
  }
  for (const [expected, texts] of [...Object.entries(slang), ...Object.entries(explicit)]) {
    if (expected === "possible_transliteration") continue;
    for (const text of texts) {
      assert.notDeepEqual(predict(text).label, labels.possible_transliteration, text);
    }
  }
}

test("Burn linear handles Finglish and preserves minority words on mixed chat templates", async () => {
  const pkg = new URL("../packages/ns-language-classifier/dist/", import.meta.url);
  const { initSync, NetspeakClassifierLinear } = await import(new URL("classifier.js", pkg));
  initSync({ module: await readFile(new URL("classifier_bg.wasm", pkg)) });
  const model = new NetspeakClassifierLinear(await readFile(new URL("../../ns-language-classifier-weights/dist/linear.bin", pkg)));
  try {
    checkChat(text => model.predict(text), 138);
    checkSwitches(text => model.predict(text));
  } finally {
    model.free();
  }
});

function checkChat(predict, expectedCorrect) {
  checkFinglish(predict);
  for (const [label, text] of Object.entries(examples)) {
    assert.deepEqual(predict(text).label, labels[label], text);
  }
  for (const data of [development, holdout, challenge, slang, explicit]) {
    let correct = 0;
    for (const [expected, texts] of Object.entries(data)) {
      for (const text of texts) {
        const { label, votes, words, calibration } = predict(text);
        if (label.kind === "language") {
          assert.ok(Number.isInteger(calibration.confidence), text);
        } else {
          assert.equal(calibration, null, text);
        }
        const key = Object.keys(labels).find(k => labels[k].kind === label.kind && labels[k].value === label.value);
        assert.ok(key, text);
        assert.equal(votes.length, 3);
        assert.ok(votes.every(n => Number.isInteger(n) && n >= 0));
        assert.ok(votes.reduce((sum, n) => sum + n, 0) <= words);
        if (key === expected) correct++;
      }
    }
    if (data === holdout) assert.equal(correct, expectedCorrect);
  }
}

for (const [name, file, chatCorrect] of [
  ["lingua", null, 128],
  ["fasttext", "lid.176.ftz", 121],
]) {
  test(name + " reproduces native regression results in WASM", async t => {
    const requests = [];
    const pkg = new URL("../packages/ns-language-classifier-" + name + "/", import.meta.url);
    const { loadClassifier } = await import(new URL("dist/index.js", pkg));
    const weights = file && new URL("../ns-language-classifier-" + name + "-weights/dist/" + file, pkg);
    t.mock.method(globalThis, "fetch", async url => {
      requests.push(url);
      const wasm = url.endsWith(".wasm");
      const path = wasm ? new URL(url) : weights;
      return new Response(await readFile(path), {
        headers: { "Content-Type": wasm ? "application/wasm" : "application/octet-stream" },
      });
    });
    const first = loadClassifier();
    assert.equal(loadClassifier(), first);
    const { predict, timings } = await first;
    assert.equal(requests.length, file ? 2 : 1);
    if (file) assert.equal(requests[1], "/ns-language-classifier/" + file);
    assert.equal(timings.weightsBytes, weights ? (await stat(weights)).size : 0);
    assert.ok(timings.wasmBytes > 0);
    checkChat(predict, chatCorrect);
    if (name === "fasttext") {
      checkChat(text => predict(text, true), 124);
      assert.equal(requests.length, 2);
    }
  });
}

test("Burn linear fits the compressed WASM and weights budget", async () => {
  const assets = [
    "../packages/ns-language-classifier/dist/classifier_bg.wasm",
    "../packages/ns-language-classifier-weights/dist/linear.bin",
  ];
  const sizes = await Promise.all(assets.map(async asset =>
    brotliCompressSync(await readFile(new URL(asset, import.meta.url))).length));
  const total = sizes[0] + sizes[1];
  assert.ok(total <= budgets.compressedBytes, `Burn linear uses ${total} compressed bytes`);
});
