import type { Classifier } from "ns-language-classifier";
import development from "../../ns_language_classifier_eval/cases.json" with { type: "json" };
import holdout from "../../ns_language_classifier_eval/holdout.json" with { type: "json" };

const datasets = { development, holdout };
export type Dataset = keyof typeof datasets;

export function evaluate(model: Pick<Classifier, "predict" | "languages">, dataset: Dataset = "development") {
  const cases = datasets[dataset];
  const results = Object.entries(cases).flatMap(([expected, messages]) =>
    messages.map(text => ({
      expected,
      predicted: model.predict(text).label,
      length: Array.from(text).length,
    })),
  );

  const hits = results.filter(r => r.expected === r.predicted);
  const labels = Object.keys(cases).map(label => {
    const correct = hits.filter(r => r.expected === label).length;
    const expected = results.filter(r => r.expected === label).length;
    const predicted = results.filter(r => r.predicted === label).length;
    return {
      label, correct, expected,
      precision: predicted ? correct / predicted : 0,
      recall: expected ? correct / expected : 0,
      f1: correct ? 2 * correct / (expected + predicted) : 0,
    };
  });

  // Match the Rust evaluator's character ranges, including spaces and emoji.
  const ranges = [
    { name: "0–4", min: 0, max: 4 },
    { name: "5–12", min: 5, max: 12 },
    { name: "13+", min: 13, max: Infinity },
  ];
  const lengths = ranges.map(({ name, min, max }) => {
    const group = results.filter(r => r.length >= min && r.length <= max);
    return { name, correct: group.filter(r => r.expected === r.predicted).length, total: group.length };
  });
  const single = results.filter(r => model.languages.includes(r.expected));
  const misses = single.filter(r => r.predicted !== r.expected);
  const wrongLanguage = misses.filter(r => model.languages.includes(r.predicted)).length;
  const singleAsMixed = misses.filter(r => r.predicted === "mixed").length;
  const abstained = misses.filter(r => r.predicted === "unknown" || r.predicted === "ambiguous").length;
  const mixed = results.filter(r => r.predicted === "mixed");
  return {
    correct: hits.length, total: results.length, labels, lengths,
    singleLanguage: single.length, wrongLanguage, singleAsMixed, abstained,
    other: misses.length - wrongLanguage - singleAsMixed - abstained,
    falseMixed: mixed.filter(r => r.expected !== "mixed").length, predictedMixed: mixed.length,
  };
}
