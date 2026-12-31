import { createLoader } from "ns-language-classifier/runtime";
import init, { NetspeakClassifierLinear } from "./wasm.js";
import { weights } from "../dist/weights.js";

export const loadClassifier = createLoader(
  { wasmUrl: new URL("./linear_bg.wasm", import.meta.url).href, ...weights },
  init,
  (bytes) => {
    const model = new NetspeakClassifierLinear(bytes);
    return { predict: model.predict.bind(model) };
  },
);
