// Compare HTTP encodings without replacing the assets served by the playground.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { brotliCompressSync, brotliDecompressSync, constants, gzipSync, gunzipSync } from "node:zlib";
import development from "../apps/ns_language_classifier_eval/cases.json" with { type: "json" };
import challenge from "../apps/ns_language_classifier_eval/challenge.json" with { type: "json" };
import holdout from "../apps/ns_language_classifier_eval/holdout.json" with { type: "json" };

const dist = new URL("../packages/ns-language-classifier/dist/", import.meta.url);
const wasm = readFileSync(new URL("classifier_bg.wasm", dist));
const weights = readFileSync(new URL("../packages/ns-language-classifier-weights/dist/ngram.bin", import.meta.url));
const messages = [development, holdout, challenge].flatMap(set => Object.values(set).flat());

function measure(name, bytes) {
  const gzip = gzipSync(bytes, { level: 9 });
  assert.deepEqual(gunzipSync(gzip), bytes);
  function brotli(quality) {
    const encoded = brotliCompressSync(bytes, {
      params: { [constants.BROTLI_PARAM_QUALITY]: quality },
    });
    assert.deepEqual(brotliDecompressSync(encoded), bytes);
    return encoded.length;
  }
  return { name, raw: bytes.length, gzip9: gzip.length, brotli5: brotli(5), brotli11: brotli(11) };
}

async function outputs(bytes, variant) {
  // Each glue module caches its first WASM instance. Isolate the variants.
  const { initSync, NetspeakClassifierNgram } = await import(new URL(`classifier.js?${variant}`, dist));
  initSync({ module: bytes });
  const model = new NetspeakClassifierNgram(weights);
  try {
    return messages.map(text => [model.predict(text), model.trigrams(text, 16)]);
  } finally {
    model.free();
  }
}

const sizes = [measure("weights", weights), measure("release WASM", wasm)];
const reference = await outputs(wasm, "release");
if (process.argv.includes("--wasm-opt")) {
  for (const flag of ["-Oz", "-O3"]) {
    const optimized = execFileSync("wasm-opt", ["-", "--all-features", flag, "-o", "-"], { input: wasm });
    assert.deepEqual(await outputs(optimized, flag), reference);
    sizes.push(measure(`WASM ${flag}`, optimized));
  }
  console.log(`Matched predictions and trigrams on ${messages.length} messages.`);
}
console.table(sizes);
