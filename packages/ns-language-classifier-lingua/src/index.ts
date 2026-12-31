import { createLoader } from "ns-language-classifier/runtime";
import type { Prediction } from "ns-language-classifier/loader";
import init, { LinguaClassifier } from "./wasm.js";

// predictChat applies Netspeak rules. Keep predict for existing ISO code consumers.
export const loadClassifier = createLoader(
  {
    wasmUrl: new URL("./lingua_bg.wasm", import.meta.url).href,
  },
  init,
  () => {
    const model = new LinguaClassifier();
    return {
      predictChat: (text: string): Prediction => model.predict(text),
      predict: (text: string) => model.detect(text),
    };
  },
);
