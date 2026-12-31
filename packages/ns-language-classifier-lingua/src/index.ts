import { createLoader } from "ns-language-classifier/runtime";
import type { Prediction } from "ns-language-classifier/loader";
import init, { Detector } from "../dist/lingua.js";

// predictChat applies Netspeak rules. Keep predict for existing ISO code consumers.
export const loadClassifier = createLoader(
  {
    wasmUrl: new URL("./lingua_bg.wasm", import.meta.url).href,
  },
  init,
  () => {
    const model = new Detector();
    return {
      predictChat: (text: string): Prediction => JSON.parse(model.predict_chat(text)),
      predict: (text: string) => model.predict(text),
    };
  },
);
