import { readFileSync } from "node:fs";
import { brotliCompressSync, constants } from "node:zlib";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Measure the packaged assets once, outside the browser's startup timeline.
function brotliSize(asset: string) {
  const file = readFileSync(new URL(import.meta.resolve(asset)));
  return brotliCompressSync(file, {
    params: { [constants.BROTLI_PARAM_QUALITY]: 11 },
  }).byteLength;
}

export default defineConfig({
  base: "./",
  plugins: [react()],
  define: {
    __BROTLI_BYTES__: JSON.stringify({
      wasm: brotliSize("ns-language-classifier/classifier_bg.wasm"),
      weights: brotliSize("ns-language-classifier-weights/ngram.bin"),
    }),
  },
  server: { host: "127.0.0.1", port: 8137 },
});
