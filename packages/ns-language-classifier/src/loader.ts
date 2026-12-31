import type { Language, Prediction, Trigram } from "#classifier-types";
export type { Prediction, Trigram } from "#classifier-types";
export * from "./policy.js";
import init, { NetspeakClassifierNgram } from "./wasm.js";
import { createLoader, type Assets, type LoadTimings } from "./runtime.js";
export type { Assets, LoadTimings, NetworkTiming } from "./runtime.js";

export interface Classifier {
  languages: Language[];
  timings: LoadTimings;
  predict(text: string): Prediction;
  predictChat(text: string): Prediction;
  trigrams(text: string, limit?: number): Trigram[];
}

export const loadClassifier: (assets?: Assets) => Promise<Classifier> = createLoader(
  {
    wasmUrl: new URL("./classifier_bg.wasm", import.meta.url).href,
    weightsUrl: "/ns-language-classifier/ngram.bin",
  },
  init,
  (bytes): Omit<Classifier, "timings"> => {
    const model = new NetspeakClassifierNgram(bytes);
    const predict = (text: string): Prediction => model.predict(text);
    return {
      languages: model.languages,
      predict,
      predictChat: predict,
      trigrams: (text, limit = 16) => model.trigrams(text, limit),
    };
  },
);
