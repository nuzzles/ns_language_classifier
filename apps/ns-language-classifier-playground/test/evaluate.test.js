import assert from "node:assert/strict";
import test from "node:test";
import conversations from "../../ns_language_classifier_eval/conversations-counts.json" with { type: "json" };
import audit from "../../ns_language_classifier_eval/dialogue-audit-counts.json" with { type: "json" };
import dialogue from "../../ns_language_classifier_eval/dialogue-counts.json" with { type: "json" };
import commands from "../../ns_language_classifier_eval/commands-counts.json" with { type: "json" };
import challenge from "../../ns_language_classifier_eval/challenge.json" with { type: "json" };
import cases from "../../ns_language_classifier_eval/cases.json" with { type: "json" };
import labels from "../../ns_language_classifier_eval/labels.json" with { type: "json" };
import { decide, languages } from "ns-language-classifier/policy";
import { evaluate, predictions } from "../src/evaluate.ts";

function confident(label) {
  return {
    label,
    calibration: label.kind === "language" ? { confidence: 9990, allow: 9500, block: 9800, samples: 1000 } : null,
  };
}

test("only a known mismatch blocks a French learner", () => {
  for (const key of ["french", "shorthand", "non_linguistic"]) {
    assert.equal(decide(confident(labels[key]), "french"), "allow");
  }
  for (const key of ["english", "persian", "possible_transliteration"]) {
    assert.equal(decide(confident(labels[key]), "french"), "block");
  }
  for (const key of ["mixed", "ambiguous", "unknown", "unsupported"]) {
    assert.equal(decide(confident(labels[key]), "french"), "review");
  }
});

function score(pairs, target = "french") {
  return evaluate(pairs.map(([expected, predicted]) =>
    ({ text: expected, count: 1, length: 1, calibration: confident(labels[predicted]).calibration, expected: labels[expected], predicted: labels[predicted] })), target);
}

test("reasons are diagnostic when all learners receive the correct action", () => {
  const stats = score([
    ["non_linguistic", "shorthand"],
    ["unknown", "mixed"],
    ["ambiguous", "unsupported"],
    ["possible_transliteration", "persian"],
  ], "persian");
  assert.equal(stats.exact, 0);
  assert.equal(stats.correct, 4);
  assert.equal(stats.allTargets, 4);
  assert.equal(stats.reviews, 2);
  assert.equal(stats.mistakes.length, 0);
});

test("a correct block can hide an incorrect language", () => {
  const pairs = [["english", "persian"]];
  assert.equal(score(pairs).correct, 1);
  assert.equal(score(pairs).allTargets, 0);
  assert.equal(score(pairs).otherTargetMisses.length, 1);
  assert.equal(score(pairs, "english").falseBlocks, 1);
  assert.equal(score(pairs, "persian").wrongLanguageAllowed, 1);
});

test("counts false blocks, unsafe sends and review errors separately", () => {
  const stats = score([
    ["english", "french"], ["persian", "shorthand"], ["french", "english"],
    ["shorthand", "english"], ["ambiguous", "english"], ["unsupported", "french"],
    ["french", "unknown"], ["english", "mixed"], ["french", "french"],
  ]);
  assert.equal(stats.correct, 1);
  assert.equal(stats.falseBlocks, 3);
  assert.equal(stats.wrongLanguageAllowed, 2);
  assert.equal(stats.reviews, 2);
  assert.equal(stats.extraReviews, 2);
  assert.equal(stats.skippedReviews, 2);
  const allow = stats.decisions.find(row => row.action === "allow");
  assert.equal(allow.precision, 1 / 4);
  assert.equal(allow.recall, 1 / 4);
  assert.equal(allow.f1, 1 / 4);
});

test("reviewing every message only earns credit where required", () => {
  const rows = predictions({ predict: () => confident(labels.unknown) }, "holdout");
  for (const target of languages) {
    const stats = evaluate(rows, target);
    assert.equal(stats.correct, 32);
    assert.equal(stats.localAccuracy, null);
    assert.equal(stats.blockPrecision, null);
    assert.equal(stats.coverage, 0);
    assert.equal(stats.allTargets, 32);
    assert.equal(stats.total, 152);
    assert.equal(stats.extraReviews, 120);
    assert.equal(stats.lengths.reduce((sum, group) => sum + group.total, 0), 152);
  }
});

test("synthetic sets have disjoint messages and use the same labels", async () => {
  const { default: held } = await import("../../ns_language_classifier_eval/holdout.json", { with: { type: "json" } });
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
  assert.deepEqual(Object.keys(held).sort(), Object.keys(labels).sort());
  assert.deepEqual(Object.keys(challenge).sort(), Object.keys(labels).sort());
  for (const text of Object.values(challenge).flat()) {
    assert.ok(!seen.has(key(text)), text);
    assert.ok(Array.from(text).length <= 280);
    seen.add(key(text));
  }
  for (const [dataset, count] of [["development", 92], ["holdout", 152], ["challenge", 116]]) {
    const rows = predictions({ predict: () => confident(labels.english) }, dataset);
    assert.equal(rows.length, count);
    for (const target of languages) {
      assert.equal(evaluate(rows.map(r => ({ ...r, predicted: r.expected, calibration: confident(r.expected).calibration })), target).correct, count);
    }
  }
});

test("confidence gates each action independently", () => {
  const calibration = { confidence: 9800, allow: 9800, block: 9900, samples: 100 };
  const row = { expected: labels.french, predicted: labels.french, count: 10, length: 1, calibration };
  assert.equal(evaluate([row], "french").localCorrect, 10);
  const uncertain = evaluate([row], "english");
  assert.equal(uncertain.deferred, 10);
  assert.equal(uncertain.allTargets, 0);
  assert.equal(uncertain.reliability[0].estimated, 0.98);
  assert.equal(uncertain.reliability[0].observed, 1);
  assert.equal(uncertain.localCorrect, 0);
  const label = labels.french;
  assert.equal(decide({ label, calibration: { ...calibration, allow: null } }, "french"), "review");
  assert.equal(decide({ label, calibration: { ...calibration, confidence: 9900 } }, "english"), "block");
});

test("missing language confidence always requires review, even for a correct label", () => {
  const row = { expected: labels.french, predicted: labels.french, count: 1, length: 1, calibration: null };
  for (const target of languages) {
    const stats = evaluate([row], target);
    assert.equal(stats.reviews, 1);
    assert.equal(stats.extraReviews, 1);
    assert.equal(stats.local, 0);
    assert.equal(stats.allTargets, 0);
  }
});

test("native snapshots contain only aggregate results and match the evaluator", () => {
  for (const [snapshot, total] of [[conversations, 10000], [commands, 3000], [dialogue, 5000], [audit, 5000]]) {
    assert.deepEqual(Object.keys(snapshot).sort(), ["classifier", "fasttext", "linear", "lingua", "restricted"]);
    for (const rows of Object.values(snapshot)) {
      assert.ok(rows.every(row => !("text" in row) && row.count > 0));
      for (const target of languages) {
        const stats = evaluate(rows, target);
        assert.equal(stats.total, total);
        assert.equal(stats.local + stats.reviews, total);
        assert.equal(stats.localCorrect + stats.decisions[2].correct, stats.correct);
        assert.equal(stats.decisions[2].expected, total === 10000 ? 1200 : total === 5000 ? 500 : 0);
      }
    }
  }
  const stats = evaluate(conversations.classifier, "french");
  assert.equal(stats.localAccuracy, 1);
  assert.equal(stats.coverage, 7960 / 10000);
  assert.equal(stats.blockPrecision, 1);
  assert.equal(stats.correct, 9160);
  assert.equal(stats.eligibleAccuracy, 7960 / 8800);
  assert.equal(evaluate(dialogue.classifier, "french").localCorrect, 3709);
  assert.equal(evaluate(dialogue.linear, "french").falseBlocks, 1);
  const check = evaluate(audit.classifier, "french");
  assert.equal(check.localCorrect, 3753);
  assert.equal(check.falseBlocks, 3);
  assert.equal(check.wrongLanguageAllowed, 1);
  assert.equal(evaluate(commands.linear, "french").localCorrect, 2705);
});
