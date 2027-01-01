import { copyFile, mkdir } from "node:fs/promises";
import { join } from "node:path";

/** Copy the model to the default public path used by useLanguageClassifier(). */
export async function copyLanguageClassifierWeights({ outputDirectory }) {
  if (!outputDirectory?.trim()) throw new Error("An output directory is required");
  const directory = join(outputDirectory, "ns-language-classifier");
  await mkdir(directory, { recursive: true });
  const destination = join(directory, "linear.bin");
  for (const name of ["CREDITS.txt", "linear.bin"]) {
    await copyFile(new URL(`./dist/${name}`, import.meta.url), join(directory, name));
  }
  return destination;
}
