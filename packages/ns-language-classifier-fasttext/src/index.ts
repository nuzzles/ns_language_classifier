import { createLoader } from "ns-language-classifier/runtime";
import type { Prediction } from "ns-language-classifier/loader";
import init, { FastTextClassifier } from "./wasm.js";

// predictChat applies Netspeak rules. Keep predict for existing ISO code consumers.
export const loadClassifier = createLoader(
  {
    wasmUrl: new URL("./fasttext_bg.wasm", import.meta.url).href,
    weightsUrl: "/ns-language-classifier/lid.176.ftz",
  },
  init,
  (bytes) => {
    const model = new FastTextClassifier(bytes);
    return {
      predictChat: (text: string, restrict = false): Prediction => model.predict(text, restrict),
      predict: (text: string, restrict = false) => model.detect(text, restrict),
    };
  },
);
