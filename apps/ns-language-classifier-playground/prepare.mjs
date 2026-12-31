// Serve matching model assets and notices at the same relative URLs in dev and on Pages.
import { copyFileSync, readFileSync, writeFileSync } from "node:fs";
import { brotliCompressSync, constants } from "node:zlib";
import { copyLanguageClassifierWeights } from "ns-language-classifier-weights";

const dir = "public/ns-language-classifier";
await copyLanguageClassifierWeights({ outputDirectory: "public" });
for (const [asset, name] of [
  ["ns-language-classifier-linear-weights/linear.bin", "linear.bin"],
  ["ns-language-classifier-fasttext-weights/lid.176.ftz", "lid.176.ftz"],
  ["ns-language-classifier-fasttext-weights/CREDITS.txt", "fasttext-credits.txt"],
]) {
  copyFileSync(new URL(import.meta.resolve(asset)), dir + "/" + name);
}
for (const name of ["fasttext", "lingua"]) {
  copyFileSync(`../../packages/ns-language-classifier-${name}/LICENSE-${name}`, `${dir}/LICENSE-${name}.txt`);
}

// Measure each release artifact once, outside the startup timeline.
function size(asset) {
  const file = readFileSync(new URL(import.meta.resolve(asset)));
  return brotliCompressSync(file, {
    params: { [constants.BROTLI_PARAM_QUALITY]: 11 },
  }).byteLength;
}
const sizes = {};
for (const [name, weights] of [
  ["classifier", "ngram.bin"], ["linear", "linear.bin"], ["lingua"], ["fasttext", "lid.176.ftz"],
]) {
  const pkg = name === "classifier" ? "ns-language-classifier" : "ns-language-classifier-" + name;
  sizes[name] = {
    wasm: size(`${pkg}/${name}_bg.wasm`),
    weights: weights ? size(`${pkg}-weights/${weights}`) : 0,
  };
}
writeFileSync(dir + "/sizes.json", JSON.stringify(sizes));
