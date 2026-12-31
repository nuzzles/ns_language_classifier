import type { Classifier } from "ns-language-classifier";
import { useEffect, useMemo, useState } from "react";

export const groups = {
  Netspeak: ["classifier", "linear"],
  External: ["lingua", "fasttext", "restricted"],
} as const;
export const ids = [...groups.Netspeak, ...groups.External] as const;
export type Id = typeof ids[number];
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
  classifier: "Counts character fragments and combines word votes with chat rules.",
  linear: "Adds the scores Burn learned for each character fragment.",
  lingua: "Uses Lingua’s English, French and Persian language models.",
  fasttext: "Checks each word against 176 languages and uses the message to resolve short words.",
  restricted: "Limits fastText votes to English, French and Persian.",
};

export type Detector = Pick<Classifier, "predict" | "timings"> & Partial<Pick<Classifier, "trigrams">>;

const base = import.meta.env.BASE_URL + "ns-language-classifier/";
async function load(id: Id): Promise<Detector> {
  if (id === "classifier") {
    const { loadClassifier } = await import("ns-language-classifier/loader");
    return loadClassifier({ weightsUrl: base + "ngram.bin" });
  }
  if (id === "linear") {
    const { loadClassifier } = await import("ns-language-classifier-linear");
    const model = await loadClassifier({ weightsUrl: base + "linear.bin" });
    return { timings: model.timings, predict: model.predictChat };
  }
  if (id === "lingua") {
    const { loadClassifier } = await import("ns-language-classifier-lingua");
    const model = await loadClassifier();
    return { timings: model.timings, predict: model.predictChat };
  }
  const { loadClassifier } = await import("ns-language-classifier-fasttext");
  const model = await loadClassifier({ weightsUrl: base + "lid.176.ftz" });
  return { timings: model.timings, predict: text => model.predictChat(text, id === "restricted") };
}

export type Entry = { id: Id; model?: Detector; error?: string };

export function useDetectors() {
  const [entries, setEntries] = useState<Partial<Record<Id, Entry>>>({});
  const [attempt, setAttempt] = useState(0);
  const rows = useMemo(() => ids.map(id => entries[id] ?? { id }), [entries]);

  useEffect(() => {
    let active = true;
    function save(entry: Entry) {
      if (active) setEntries(previous => ({ ...previous, [entry.id]: entry }));
    }
    // Each package caches its own promise. One failure never blocks the rest.
    for (const id of ids) {
      load(id).then(model => save({ id, model }), error => save({ id, error: String(error) }));
    }
    return () => { active = false; };
  }, [attempt]);

  function retry() {
    setEntries(previous => Object.fromEntries(Object.entries(previous).filter(([, entry]) => entry.model)));
    setAttempt(n => n + 1);
  }

  return { entries: rows, retry };
}

export interface ViewProps {
  entries: Entry[];
  selected: Id;
  onSelect: (id: Id) => void;
}
