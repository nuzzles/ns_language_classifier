import init, { languages, predict, trigrams } from "./dist/classifier.js";

// Browsers load the bundled WASM asset. Tests can supply its bytes directly.
export async function loadClassifier(bytes) {
  await init({ module_or_path: bytes });
  return {
    languages: JSON.parse(languages()),
    predict: (text) => JSON.parse(predict(text)),
    trigrams: (text, limit = 16) => JSON.parse(trigrams(text, limit)),
  };
}
