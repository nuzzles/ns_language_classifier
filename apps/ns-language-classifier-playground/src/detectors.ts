import type { Classifier, LoadTimings } from "ns-language-classifier";
import { useEffect, useState } from "react";

export const ids = ["classifier", "linear", "lingua", "fasttext", "restricted"] as const;
export type Id = typeof ids[number];
export const names: Record<Id, string> = {
  classifier: "N-gram",
  linear: "Burn linear",
  lingua: "Lingua",
  fasttext: "fastText · 176",
  restricted: "fastText · 3",
};

export const descriptions: Record<Id, string> = {
  classifier: "Counts character fragments and combines word votes with chat rules.",
  linear: "Adds the scores Burn learned for each character fragment.",
  lingua: "Uses Lingua’s English, French and Persian language models.",
  fasttext: "Picks the highest-ranked language out of 176.",
  restricted: "Takes the first English, French or Persian result in the same fastText ranking.",
};

export type Detector = {
  timings: LoadTimings;
  predict(text: string): { label: string };
  chat?: Classifier;
};

const language = new Intl.DisplayNames(["en"], { type: "language" });
function label(code?: string) {
  if (!code) return "unknown";
  // Preserve the dataset's exact labels. Other fastText codes remain distinct.
  switch (code) {
    case "en": return "english";
    case "fr": return "french";
    case "fa": return "persian";
    default:
      // Some fastText labels are legacy Wikipedia codes.
      try { return language.of(code) ?? code; }
      catch { return code; }
  }
}

const base = import.meta.env.BASE_URL + "ns-language-classifier/";
async function load(id: Id): Promise<Detector> {
  if (id === "classifier") {
    const { loadClassifier } = await import("ns-language-classifier/loader");
    const chat = await loadClassifier({ weightsUrl: base + "ngram.bin" });
    return { chat, predict: chat.predict, timings: chat.timings };
  }
  if (id === "linear") {
    const { loadClassifier } = await import("ns-language-classifier-linear");
    const model = await loadClassifier({ weightsUrl: base + "linear.bin" });
    return { timings: model.timings, predict: text => ({ label: label(model.predict(text)) }) };
  }
  if (id === "lingua") {
    const { loadClassifier } = await import("ns-language-classifier-lingua");
    const model = await loadClassifier();
    return { timings: model.timings, predict: text => ({ label: label(model.predict(text)) }) };
  }
  const { loadClassifier } = await import("ns-language-classifier-fasttext");
  const model = await loadClassifier({ weightsUrl: base + "lid.176.ftz" });
  return { timings: model.timings, predict: text => ({ label: label(model.predict(text, id === "restricted")) }) };
}

export type Entry = { id: Id; model?: Detector; error?: string };

export function useDetectors(selected: Id, compare: boolean) {
  const [entries, setEntries] = useState<Partial<Record<Id, Entry>>>({});
  const [attempt, setAttempt] = useState(0);
  const single = compare ? null : selected;

  useEffect(() => {
    let active = true;
    function save(entry: Entry) {
      if (active) setEntries(previous => ({ ...previous, [entry.id]: entry }));
    }
    // Each package caches its own promise. One failure never blocks the rest.
    for (const id of single ? [single] : ids) {
      load(id).then(model => save({ id, model }), error => save({ id, error: String(error) }));
    }
    return () => { active = false; };
  }, [single, attempt]);

  function retry() {
    setEntries(previous => Object.fromEntries(Object.entries(previous).filter(([, entry]) => entry.model)));
    setAttempt(n => n + 1);
  }

  return { entries: (single ? [single] : ids).map(id => entries[id] ?? { id }), retry };
}

export interface ViewProps {
  entries: Entry[];
  selected: Id;
  onSelect: (id: Id) => void;
}
