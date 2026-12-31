#!/usr/bin/env node
import { parseArgs } from "node:util";
import { copyLanguageClassifierWeights } from "./index.mjs";

const usage = "Usage: copy-ns-language-classifier-weights --output <directory>";
try {
  const { values } = parseArgs({
    options: {
      output: { type: "string", short: "o" },
      help: { type: "boolean", short: "h" },
    },
  });
  if (values.help) console.log(usage);
  else if (!values.output) throw new Error(usage);
  else console.log(await copyLanguageClassifierWeights({ outputDirectory: values.output }));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
