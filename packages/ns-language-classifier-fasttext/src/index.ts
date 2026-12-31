import { createLoader } from "ns-language-classifier/runtime";
import init, { Detector } from "../dist/fasttext.js";

// Returns an ISO language code, or undefined when the detector abstains.
export const loadClassifier = createLoader(
  {
    wasmUrl: new URL("./fasttext_bg.wasm", import.meta.url).href,
    weightsUrl: "/ns-language-classifier/lid.176.ftz",
  },
  init,
  (bytes) => {
    const model = new Detector(bytes);
    return { predict: (text: string, restrict = false) => model.predict(text, restrict) };
  },
);
