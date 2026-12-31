import assert from "node:assert/strict";
import test from "node:test";
import cases from "../../ns_language_classifier_eval/cases.json" with { type: "json" };
import { evaluate } from "../src/evaluate.ts";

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
