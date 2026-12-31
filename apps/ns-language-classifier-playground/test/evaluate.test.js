import assert from "node:assert/strict";
import test from "node:test";
import cases from "../../ns_language_classifier_eval/cases.json" with { type: "json" };
import { evaluate, warmAverage } from "../src/evaluate.ts";

test("an English-only classifier has perfect English recall but misses other languages", () => {
  const languages = ["english", "french", "persian"];
  const stats = evaluate({ languages, predict: () => ({ label: "english" }) });
  const n = Object.values(cases).flat().length;
  const correct = cases.english.length;
  assert.equal(stats.total, n);
  assert.equal(stats.correct, correct);
  const english = stats.labels.find(row => row.label === "english");
  assert.equal(english.precision, correct / n);
  assert.equal(english.recall, 1);
  assert.equal(english.f1, 2 * correct / (correct + n));
  assert.equal(stats.labels.find(row => row.label === "french").precision, 0);
  assert.equal(stats.wrongLanguage, cases.french.length + cases.persian.length);
  assert.equal(stats.lengths.reduce((sum, group) => sum + group.total, 0), n);
});

test("abstaining counts as a miss without guessing a wrong language", () => {
  const stats = evaluate({ languages: ["english", "french", "persian"], predict: () => ({ label: "unknown" }) });
  assert.equal(stats.wrongLanguage, 0);
  assert.equal(stats.correct, cases.unknown.length);
});

test("single-language misses are separate from mixed errors across the full set", () => {
  const answers = new Map(Object.entries(cases).flatMap(([label, texts]) => texts.map(text => [text, label])));
  answers.set(cases.english[0], "french");
  answers.set(cases.english[1], "mixed");
  answers.set(cases.french[0], "unknown");
  answers.set(cases.persian[0], "ambiguous");
  answers.set(cases.persian[1], "unsupported");
  answers.set(cases.unsupported[0], "mixed");

  const stats = evaluate({
    languages: ["english", "french", "persian"],
    predict: text => ({ label: answers.get(text) }),
  });
  assert.equal(stats.wrongLanguage, 1);
  assert.equal(stats.singleAsMixed, 1);
  assert.equal(stats.abstained, 2);
  assert.equal(stats.other, 1);
  assert.equal(stats.falseMixed, 2);
  assert.equal(stats.predictedMixed, cases.mixed.length + 2);
});

test("the independent set has unique messages and no development examples", async () => {
  const { default: held } = await import("../../ns_language_classifier_eval/holdout.json", { with: { type: "json" } });
  const languages = ["english", "french", "persian"];
  const key = text => text.normalize("NFC").trim().toLowerCase().replace(/\s+/g, " ");
  const seen = new Set(Object.values(cases).flat().map(key));
  assert.deepEqual(Object.keys(held).sort(), Object.keys(cases).sort());
  for (const [label, messages] of Object.entries(held)) {
    assert.equal(messages.length, languages.includes(label) ? 32 : 8);
    for (const text of messages) {
      assert.ok(!seen.has(key(text)), text);
      seen.add(key(text));
    }
  }
  const stats = evaluate({ languages, predict: () => ({ label: "persian" }) }, "holdout");
  assert.equal(stats.correct, 32);
  assert.equal(stats.total, 152);
});

test("all ten labels count toward accuracy and warm timings", () => {
  for (const [dataset, count] of [["development", 92], ["holdout", 152]]) {
    const seen = new Set();
    const model = { predict: text => { seen.add(text); return { label: "english" }; } };
    const stats = evaluate(model, dataset);
    assert.equal(stats.labels.length, 10);
    assert.equal(stats.total, count);
    assert.equal(stats.offered, count);
    assert.equal(stats.wrongHints, count - stats.correct);
    assert.equal(stats.mistakes.length, stats.wrongHints);
    assert.ok(stats.mistakes.some(r => r.expected === "shorthand"));
    seen.clear();
    warmAverage(model, dataset);
    assert.equal(seen.size, count);
  }
});

test("a correct abstention counts toward accuracy without offering a hint", () => {
  const stats = evaluate({ predict: () => ({ label: "ambiguous" }) });
  assert.equal(stats.offered, 0);
  assert.equal(stats.wrongHints, 0);
  assert.equal(stats.correct, cases.ambiguous.length);
});

test("comparison warms up the model without an evaluation run", () => {
  const messages = Object.values(cases).flat();
  const calls = [];
  warmAverage({ predict(text) { calls.push(text); return { label: "unknown" }; } }, "development");
  // One warm-up followed by ten timed passes, all on the same messages.
  assert.deepEqual(calls, Array(11).fill(messages).flat());
});
