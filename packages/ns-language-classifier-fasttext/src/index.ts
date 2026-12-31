import { createLoader } from "ns-language-classifier/runtime";
import type { Prediction } from "ns-language-classifier/loader";
import init, { Detector } from "../dist/fasttext.js";

// predictChat applies Netspeak rules. Keep predict for existing ISO code consumers.
export const loadClassifier = createLoader(
  {
    wasmUrl: new URL("./fasttext_bg.wasm", import.meta.url).href,
    weightsUrl: "/ns-language-classifier/lid.176.ftz",
  },
  init,
  (bytes) => {
    const model = new Detector(bytes);
    return {
      predictChat: (text: string, restrict = false): Prediction => JSON.parse(model.predict_chat(text, restrict)),
      predict: (text: string, restrict = false) => model.predict(text, restrict),
    };
  },
);
