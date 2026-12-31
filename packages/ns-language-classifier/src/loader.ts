import init, { Classifier as WasmClassifier, languages } from "../dist/classifier.js";
import { createLoader, type Assets, type LoadTimings } from "./runtime.js";
export type { Assets, LoadTimings, NetworkTiming } from "./runtime.js";

export interface Prediction {
  label: string;
  /** One count per language, in the order of Classifier.languages. */
  votes: number[];
  /** Includes words that abstained. */
  words: number;
}

export interface Trigram {
  text: string;
  counts: number[];
}

export interface Classifier {
  languages: string[];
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
    const model = new WasmClassifier(bytes);
    const predict = (text: string): Prediction => JSON.parse(model.predict(text));
    return {
      languages: JSON.parse(languages()),
      predict,
      predictChat: predict,
      trigrams: (text, limit = 16) => JSON.parse(model.trigrams(text, limit)),
    };
  },
);
