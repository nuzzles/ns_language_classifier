import { createLoader } from "ns-language-classifier/runtime";
import type { Prediction } from "ns-language-classifier/loader";
import init, { NetspeakClassifierLinear } from "./wasm.js";

// predictChat applies Netspeak rules. Keep predict for existing ISO code consumers.
export const loadClassifier = createLoader(
  {
    wasmUrl: new URL("./linear_bg.wasm", import.meta.url).href,
    weightsUrl: "/ns-language-classifier/linear.bin",
  },
  init,
  (bytes) => {
    const model = new NetspeakClassifierLinear(bytes);
    return {
      predictChat: (text: string): Prediction => model.predict(text),
      predict: (text: string) => model.detect(text),
    };
  },
);
