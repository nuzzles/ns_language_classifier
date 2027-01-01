import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { copyLanguageClassifierWeights } from "ns-language-classifier-weights";

const cli = fileURLToPath(new URL("./cli.mjs", import.meta.url));

test("the API and CLI copy the trained model and preserve other public files", async t => {
  const outputDirectory = await mkdtemp(join(tmpdir(), "classifier weights "));
  t.after(() => rm(outputDirectory, { recursive: true, force: true }));
  const original = await readFile(new URL("../../crates/ns_language_classifier_linear/linear.bin", import.meta.url));
  const model = await copyLanguageClassifierWeights({ outputDirectory });
  assert.equal(model, join(outputDirectory, "ns-language-classifier", "linear.bin"));
  assert.deepEqual(await readFile(model), original);

  const notice = new URL("../../training-data/CREDITS.txt", import.meta.url);
  assert.deepEqual(await readFile(join(outputDirectory, "ns-language-classifier", "CREDITS.txt")), await readFile(notice));

  const other = join(outputDirectory, "ns-language-classifier", "keep.txt");
  await writeFile(other, "keep");
  await writeFile(model, "stale");
  execFileSync(process.execPath, [cli, "--output", outputDirectory], { cwd: tmpdir() });
  assert.deepEqual(await readFile(model), original);
  assert.equal(await readFile(other, "utf8"), "keep");
});

test("the CLI requires an explicit output directory", () => {
  const result = spawnSync(process.execPath, [cli], { encoding: "utf8" });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /--output/);
});
