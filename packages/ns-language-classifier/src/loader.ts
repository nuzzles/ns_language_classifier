import { createLoader } from "./runtime.js";
import init, { NetspeakClassifierLinear } from "./wasm.js";
import { weights } from "../dist/weights.js";
export type { Prediction, Trigram } from "#classifier-types";
export type { Assets, LoadTimings, NetworkTiming } from "./runtime.js";
export * from "./policy.js";

export type Classifier = Awaited<ReturnType<typeof loadClassifier>>;

export const loadClassifier = createLoader(
  { wasmUrl: new URL("./classifier_bg.wasm", import.meta.url).href, ...weights },
  init,
  (bytes) => {
    const model = new NetspeakClassifierLinear(bytes);
    return {
      languages: model.languages,
      predict: model.predict.bind(model),
      trigrams: (text: string, limit = 16) => model.trigrams(text, limit),
    };
  },
);
