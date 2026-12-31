import { createLoader } from "ns-language-classifier/runtime";
import init, { Detector } from "../dist/lingua.js";

// Returns an ISO language code, or undefined when the detector abstains.
export const loadClassifier = createLoader(
  {
    wasmUrl: new URL("./lingua_bg.wasm", import.meta.url).href,
  },
  init,
  () => {
    const model = new Detector();
    return { predict: (text: string) => model.predict(text) };
  },
);
