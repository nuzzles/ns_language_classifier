import { copyFile, mkdir } from "node:fs/promises";
import { join } from "node:path";

/** Copy the model to the default public path used by useLanguageClassifier(). */
export async function copyLanguageClassifierWeights({ outputDirectory }) {
  if (!outputDirectory?.trim()) throw new Error("An output directory is required");
  const directory = join(outputDirectory, "ns-language-classifier");
  await mkdir(directory, { recursive: true });
  const destination = join(directory, "ngram.bin");
  await copyFile(new URL("./dist/ngram.bin", import.meta.url), destination);
  return destination;
}
