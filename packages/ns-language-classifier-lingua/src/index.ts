import { createLoader } from "ns-language-classifier/runtime";
import init, { LinguaClassifier } from "./wasm.js";

export const loadClassifier = createLoader(
  { wasmUrl: new URL("./lingua_bg.wasm", import.meta.url).href },
  init,
  () => {
    const model = new LinguaClassifier();
    return { predict: model.predict.bind(model) };
  },
);
