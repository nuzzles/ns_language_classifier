import { decide, languages, type Decision, type Label, type Language, type Calibration } from "ns-language-classifier/policy";
import development from "../../ns_language_classifier_eval/cases.json" with { type: "json" };
import holdout from "../../ns_language_classifier_eval/holdout.json" with { type: "json" };
import challenge from "../../ns_language_classifier_eval/challenge.json" with { type: "json" };
import slang from "../../ns_language_classifier_eval/slang.json" with { type: "json" };
import explicit from "../../ns_language_classifier_eval/explicit.json" with { type: "json" };
import labels from "../../ns_language_classifier_eval/labels.json" with { type: "json" };

export const datasets = { challenge, slang, explicit, holdout, development };
export type Dataset = keyof typeof datasets;
type Predictor = { predict(text: string): { label: Label; calibration: Calibration | null } };
const expectedLabels = labels as Record<keyof typeof development, Label>;

// Large public datasets use native counts. Only the small chat sets contain text.
export type Row = {
  text?: string;
  count: number;
  length: number;
  expected: Label;
  predicted: Label;
  calibration: Calibration | null;
};

export function predictions(model: Predictor, dataset: Dataset): Row[] {
  const cases: Partial<Record<keyof typeof development, string[]>> = datasets[dataset];
  return (Object.keys(cases) as Array<keyof typeof cases>).flatMap(key =>
    (cases[key] ?? []).map(text => {
      const { label, calibration } = model.predict(text);
      const n = Array.from(text).length;
      return { text, expected: expectedLabels[key], predicted: label, calibration,
        length: n <= 4 ? 0 : n <= 12 ? 1 : 2, count: 1 };
    }),
  );
}

export function count(rows: Row[]) {
  return rows.reduce((sum, row) => sum + row.count, 0);
}

// The dataset supplies the known answer. Only model predictions need a score.
function expectedDecision(label: Label, target: Language): Decision {
  switch (label.kind) {
    case "language":
    case "transliteration":
      return label.value === target ? "allow" : "block";
    case "unintelligible":
      return "allow";
    case "unknown":
    case "ambiguous":
      return "review";
  }
}

export function evaluate(messages: Row[], target: Language) {
  const results = messages.map(row => {
    const input = { label: row.predicted, calibration: row.calibration };
    return {
      ...row, wanted: expectedDecision(row.expected, target), actual: decide(input, target),
      allTargets: languages.every(lang => expectedDecision(row.expected, lang) === decide(input, lang)),
    };
  });
  const total = count(results);
  const mistakes = results.filter(r => r.wanted !== r.actual);
  const decisions = (["allow", "block", "review"] as const).map(action => {
    const correct = count(results.filter(r => r.wanted === action && r.actual === action));
    const expected = count(results.filter(r => r.wanted === action));
    const predicted = count(results.filter(r => r.actual === action));
    return {
      action, correct, expected, predicted,
      precision: predicted ? correct / predicted : null,
      recall: expected ? correct / expected : null,
      f1: expected + predicted ? 2 * correct / (expected + predicted) : null,
    };
  });
  const lengths = ["0–4", "5–12", "13+"].map((name, i) => {
    const group = results.filter(r => r.length === i);
    return { name, correct: count(group.filter(r => r.wanted === r.actual)), total: count(group) };
  });
  const local = total - decisions[2].predicted;
  const localCorrect = decisions[0].correct + decisions[1].correct;
  const eligible = total - decisions[2].expected;
  const reliability = [0, 9000, 9500, 9900].map((min, i, bins) => {
    const max = bins[i + 1] ?? 10001;
    const group = results.filter(r => r.calibration && r.calibration.confidence >= min && r.calibration.confidence < max);
    const n = count(group);
    const sum = group.reduce((s, r) => s + r.count * r.calibration!.confidence, 0);
    const correct = count(group.filter(r =>
      (r.expected.kind === "language" || r.expected.kind === "transliteration") && r.expected.value === r.predicted.value));
    return { min, n, estimated: n ? sum / n / 10000 : null, observed: n ? correct / n : null };
  }).filter(bucket => bucket.n > 0);
  return {
    correct: total - count(mistakes), total, decisions, lengths, mistakes, reliability,
    eligibleAccuracy: eligible ? localCorrect / eligible : null,
    local, localCorrect, localAccuracy: local ? localCorrect / local : null,
    blockPrecision: decisions[1].precision, coverage: local / total,
    exact: count(results.filter(r => r.expected.kind === r.predicted.kind && r.expected.value === r.predicted.value)),
    allTargets: count(results.filter(r => r.allTargets)),
    otherTargetMisses: results.filter(r => !r.allTargets && r.actual === r.wanted),
    falseBlocks: count(mistakes.filter(r => r.actual === "block")),
    wrongLanguageAllowed: count(mistakes.filter(r => r.wanted === "block" && r.actual === "allow")),
    reviews: total - local,
    deferred: count(results.filter(r => r.actual === "review" && r.predicted.kind === "language")),
    extraReviews: count(mistakes.filter(r => r.actual === "review")),
    skippedReviews: count(mistakes.filter(r => r.wanted === "review")),
  };
}
