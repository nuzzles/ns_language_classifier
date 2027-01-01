import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const [, , work, file] = process.argv;
const dist = resolve(work, "dist");
const bytes = readFileSync(resolve(work, file));

function emit(name, value) {
  const json = JSON.stringify(value);
  const readonly = Array.isArray(value) ? "readonly " : "";
  writeFileSync(resolve(dist, name + ".js"), `export const ${name} = ${json};\n`);
  writeFileSync(resolve(dist, name + ".d.ts"), `export declare const ${name}: ${readonly}${json};\n`);
}

// Fetch checks the exact model paired with this build, including on a CDN cache hit.
emit("weights", {
  weightsUrl: "/ns-language-classifier/" + file,
  integrity: "sha256-" + createHash("sha256").update(bytes).digest("base64"),
});

if (file === "linear.bin") {
  // Keep the language picker independent of the browser's model download.
  const { initSync, NetspeakClassifierLinear } = await import(pathToFileURL(resolve(dist, "classifier.js")));
  initSync({ module: readFileSync(resolve(dist, "classifier_bg.wasm")) });
  const model = new NetspeakClassifierLinear(bytes);
  emit("languages", model.languages);
  model.free();
}
