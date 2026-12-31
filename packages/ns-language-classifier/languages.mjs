import { readFileSync, writeFileSync } from "node:fs";
import { initSync, NetspeakClassifierNgram } from "./dist/classifier.js";

// Capture Rust's vote order once so a language picker can render before WASM loads.
initSync({ module: readFileSync("dist/classifier_bg.wasm") });
const weights = readFileSync(new URL(import.meta.resolve("ns-language-classifier-weights/ngram.bin")));
const model = new NetspeakClassifierNgram(weights);
const order = JSON.stringify(model.languages);
model.free();
writeFileSync("dist/languages.js", `export const languages = ${order};\n`);
writeFileSync("dist/languages.d.ts", `export declare const languages: readonly ${order};\n`);
