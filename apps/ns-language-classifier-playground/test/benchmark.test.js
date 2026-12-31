import assert from "node:assert/strict";
import test from "node:test";
import { benchmark } from "../src/benchmark.ts";
import { budgetScore, budgets, limitMessage, probes, withinBudget } from "../src/budgets.ts";
import { datasets } from "../src/evaluate.ts";

test("message length uses Unicode characters and never splits a surrogate pair", () => {
  const text = "ب".repeat(279) + "🎮";
  assert.equal(limitMessage(text + "abc"), text);
  assert.equal(limitMessage("🎮".repeat(300)), "🎮".repeat(280));
  for (const probe of probes) assert.equal(Array.from(probe).length, budgets.characters);
  for (const data of Object.values(datasets)) {
    for (const text of Object.values(data).flat()) assert.equal(limitMessage(text), text);
  }
});

test("message peaks must fit one 120 FPS frame before rounding", () => {
  assert.equal(budgets.messageMs, 1000 / 120);
  assert.ok(withinBudget(8.333, budgets.messageMs));
  assert.ok(!withinBudget(8.334, budgets.messageMs));
});

test("limits include the boundary and compare before display rounding", () => {
  for (const limit of [budgets.messageMs, budgets.startupMs, budgets.compressedBytes]) {
    assert.ok(withinBudget(limit, limit));
    assert.ok(!withinBudget(limit + 0.01, limit));
  }
});

test("comparison covers every message and probe with a warm-up and ten measured passes", async () => {
  const messages = Object.values(datasets.development).flat();
  const calls = [];
  const run = await benchmark([{ predict(text) { calls.push(text); } }], messages, new AbortController().signal);
  assert.deepEqual(calls, Array(11).fill([...messages, ...probes]).flat());
  assert.ok(run.models[0].peak <= run.combined.peak);
});

test("the peak includes a slow call and excludes warm-up and time between messages", async t => {
  let clock = 0;
  t.mock.method(performance, "now", () => clock);
  let calls = 0;
  const run = await benchmark([
    { predict() { clock += ++calls === 1 ? 80 : calls === 10 ? 51 : 0; } },
    { predict() { clock += 0.25; } },
  ], ["go"], new AbortController().signal);
  assert.equal(run.models[0].peak, 51);
  assert.equal(run.models[0].p95, 0);
  assert.equal(run.models[1].peak, 0.25);
  assert.equal(run.combined.peak, 51.25);
});

test("leaving comparison cancels the benchmark", async () => {
  const controller = new AbortController();
  let calls = 0;
  const model = { predict() { calls++; controller.abort(); } };
  assert.equal(await benchmark([model], ["test"], controller.signal), undefined);
  assert.equal(calls, 1);
});

test("graded readings use decimal MB and saturate at twice the budget", () => {
  const limit = budgets.compressedBytes;
  assert.equal(limit, 1_000_000);
  assert.equal(withinBudget(1_000_001, limit), false);
  assert.deepEqual([0, 500000, limit, 1500000, 3000000].map(n => budgetScore(n, limit)),
    [1, 0.75, 0.5, 0.25, 0]);
});
