import { useClassifier, useLanguageClassifier, type Classifier, type ClassifierState } from "ns-language-classifier";
import { loadClassifier as linear } from "ns-language-classifier-linear";
import { loadClassifier as lingua } from "ns-language-classifier-lingua";
import { loadClassifier as fastText } from "ns-language-classifier-fasttext";
import { useMemo } from "react";

export const groups = {
  Netspeak: ["classifier", "linear"],
  External: ["lingua", "fasttext", "restricted"],
} as const;
export type Id = (typeof groups)[keyof typeof groups][number];
export function origin(id: Id) {
  return groups.Netspeak.some(model => model === id) ? "Netspeak" : "External";
}
export const names: Record<Id, string> = {
  classifier: "N-gram",
  linear: "Burn linear",
  lingua: "Lingua",
  fasttext: "fastText · 176",
  restricted: "fastText · 3",
};

export const descriptions: Record<Id, string> = {
  classifier: "Looks up known words and scores unfamiliar words by their character fragments.",
  linear: "Adds the scores Burn learned for each character fragment.",
  lingua: "Uses Lingua’s English, French and Persian language models.",
  fasttext: "Checks each word against 176 languages and uses the message to resolve short words.",
  restricted: "Limits fastText votes to English, French and Persian.",
};

export type Detector = Pick<Classifier, "predict" | "timings"> & Partial<Pick<Classifier, "trigrams">>;

const base = import.meta.env.BASE_URL + "ns-language-classifier/";

export type ReadyEntry = { id: Id; model: Detector };
export type Entry = { id: Id; model?: Detector; error?: Error };

function entry(id: Id, state: ClassifierState<Detector>): Entry {
  switch (state.status) {
    case "loading": return { id };
    case "error": return { id, error: state.error };
    case "ready": return { id, model: state.classifier };
  }
}

export function useDetectors() {
  const ngram = useLanguageClassifier({ weightsUrl: base + "ngram.bin" });
  const burn = useClassifier(linear, { weightsUrl: base + "linear.bin" });
  const reference = useClassifier(lingua);
  const fast = useClassifier(fastText, { weightsUrl: base + "lid.176.ftz" });

  // Both rankings use one fastText handle, one download and one retry.
  const entries = useMemo(() => [
    entry("classifier", ngram),
    entry("linear", burn),
    entry("lingua", reference),
    entry("fasttext", fast),
    fast.status === "ready"
      ? { id: "restricted" as const, model: {
        timings: fast.classifier.timings,
        predict: (text: string) => fast.classifier.predict(text, true),
      } }
      : entry("restricted", fast),
  ], [ngram, burn, reference, fast]);

  function retry() {
    for (const state of [ngram, burn, reference, fast]) {
      if (state.status === "error") state.retry();
    }
  }
  return { entries, retry };
}
