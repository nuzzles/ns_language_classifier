import { probes } from "./budgets.ts";

type Predictor = { predict(text: string): unknown };

function summarize(times: number[]) {
  times.sort((a, b) => a - b);
  return {
    mean: times.reduce((sum, t) => sum + t, 0) / times.length,
    p95: times[Math.ceil(times.length * 0.95) - 1],
    peak: times[times.length - 1],
  };
}

// Measure the same sequence as a keystroke. Yield between messages so opening
// Comparison doesn't turn thousands of short predictions into one long task.
export async function benchmark(models: Predictor[], messages: string[], signal: AbortSignal) {
  const samples = models.map((): number[] => []);
  const combined: number[] = [];
  const inputs = messages.concat(probes);
  let sliceStart = performance.now();
  for (let pass = 0; pass <= 10; pass++) {
    for (const text of inputs) {
      if (signal.aborted) return;
      const start = performance.now();
      for (let i = 0; i < models.length; i++) {
        const before = performance.now();
        models[i].predict(text);
        const elapsed = performance.now() - before;
        if (pass) samples[i].push(elapsed);
      }
      const end = performance.now();
      if (pass) combined.push(end - start);
      if (end - sliceStart >= 4) {
        await new Promise(resolve => setTimeout(resolve, 0));
        sliceStart = performance.now();
      }
    }
  }
  return { models: samples.map(summarize), combined: summarize(combined) };
}
