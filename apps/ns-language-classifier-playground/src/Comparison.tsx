import { useEffect, useState } from "react";
import { Activity, Check, TriangleAlert } from "lucide-react";
import { benchmark } from "./benchmark";
import { grade } from "./grade";
import { budgetScore, budgets, targetFps, withinBudget } from "./budgets";
import { datasets } from "./evaluate";
import { compressed, Initialization } from "./Initialization";
import { Chart, ReportHeader, type ReportProps } from "./Report";
import { ms } from "./time";

const frameTime = budgets.messageMs.toFixed(2) + " ms";
const bytes = (n: number) => n >= 1e6 ? (n / 1e6).toFixed(2) + " MB" : Math.round(n / 1000) + " kB";
const time = (n: number) => n < 1 ? (1000 * n).toFixed(1) + " µs" : ms(n);
type Run = NonNullable<Awaited<ReturnType<typeof benchmark>>>;

function reading(amount: number, limit: number, format: (n: number) => string) {
  const pass = withinBudget(amount, limit);
  const Icon = pass ? Check : TriangleAlert;
  return (
    <span className="rating" style={grade(budgetScore(amount, limit))}>
      {format(amount)}
      <Icon className="size-3.5" aria-hidden />
      <span className="sr-only">{pass ? "Within budget" : "Over budget"}</span>
    </span>
  );
}

export function Comparison({ entries, dataset, setDataset }: ReportProps) {
  const [sample, setSample] = useState<{ dataset: string; run: Run }>();
  useEffect(() => {
    const controller = new AbortController();
    const messages = Object.values(datasets[dataset]).flat();
    benchmark(entries.map(entry => entry.model), messages, controller.signal).then(run => {
      if (run && !controller.signal.aborted) setSample({ dataset, run });
    });
    return () => controller.abort();
  }, [entries, dataset]);

  const run = sample?.dataset === dataset ? sample.run : undefined;
  const results = entries.map(({ id, model }, i) => ({
    id, timings: model.timings, speed: run?.models[i],
  }));
  const raw = results.map(({ timings }) => timings.wasmBytes + timings.weightsBytes);
  const smallest = Math.min(...raw);
  const range = Math.max(...raw) - smallest;
  const chart = {
    results,
    description: () => "Timings and downloads in this browser.",
    details: ({ id, timings, speed }: typeof results[number]) => (
      <>
        {speed && <section className="panel p-4">
          <h2>Time per message</h2>
          <dl>
            <div><dt>Mean</dt><dd>{time(speed.mean)}</dd></div>
            <div><dt>95th percentile</dt><dd>{ms(speed.p95)}</dd></div>
            <div><dt>Slowest observed</dt><dd>{ms(speed.peak)}</dd></div>
          </dl>
          <p>Ten warm passes over the selected data set plus five {budgets.characters}-character samples. Includes synchronous JS and WASM. Excludes rendering.</p>
        </section>}
        <Initialization id={id} timings={timings} />
      </>
    ),
  };

  return (
    <>
      <ReportHeader dataset={dataset} setDataset={setDataset} />
      <div className="charts">
        <Chart {...chart} title="Time per message" budget={"≤ " + frameTime}
          note={run ? "Mean / peak · up to " + budgets.characters + " characters" : "Measuring warm calls…"}
          value={r => r.speed?.mean ?? 0}
          format={(mean, { speed }) => speed ? (
            <span className="inline-flex items-center gap-1">
              <span style={grade(budgetScore(mean, budgets.messageMs))}>{time(mean)}</span> <span className="text-muted-foreground">/</span> {reading(speed.peak, budgets.messageMs, ms)}
            </span>
          ) : "—"} />
        <Chart {...chart} title="Startup" budget={"≤ " + budgets.startupMs + " ms"}
          note="First request to ready · fastText shares one download"
          value={r => r.timings.totalMs} format={n => reading(n, budgets.startupMs, ms)} />
        <Chart {...chart} title="Compressed size" budget={"≤ " + budgets.compressedBytes / 1e6 + " MB"}
          note="WASM + weights · Brotli"
          value={({ id }) => compressed(id).wasm + compressed(id).weights}
          format={n => reading(n, budgets.compressedBytes, bytes)} />
        <Chart {...chart} title="Uncompressed size" budget="No limit" note="WASM + weights · Graded from smallest to largest"
          value={({ timings }) => timings.wasmBytes + timings.weightsBytes} format={n => (
            <span className="rating" style={grade(range ? 1 - (n - smallest) / range : null)}>{bytes(n)}</span>
          )} />
      </div>
      <div className="panel mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 text-sm">
        <span className="flex items-center gap-2 font-medium"><Activity className="size-4 text-primary" />Main thread</span>
        <span role="status" className="inline-flex items-center gap-1">
          {run ? <>All {entries.length} predictions · {reading(run.combined.peak, budgets.messageMs, n => ms(n) + " peak")}</> : "Measuring…"}
        </span>
        <span className="text-muted-foreground">One frame at {targetFps} FPS · {frameTime}</span>
        <span className="ml-auto flex items-center gap-1.5 text-xs text-muted-foreground">
          <Check className="size-3.5 text-[var(--good)]" />Within budget
          <span className="grade-scale rotate-180" aria-hidden />
          <TriangleAlert className="size-3.5 text-[var(--poor)]" />Over
        </span>
      </div>
    </>
  );
}
