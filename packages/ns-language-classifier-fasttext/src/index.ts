import { createLoader } from "ns-language-classifier/runtime";
import init, { FastTextClassifier } from "./wasm.js";
import { weights } from "../dist/weights.js";

export const loadClassifier = createLoader(
  { wasmUrl: new URL("./fasttext_bg.wasm", import.meta.url).href, ...weights },
  init,
  (bytes) => {
    const model = new FastTextClassifier(bytes);
    return { predict: model.predict.bind(model) };
  },
);
