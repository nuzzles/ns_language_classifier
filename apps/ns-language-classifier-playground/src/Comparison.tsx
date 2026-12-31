import { useMemo } from "react";
import { warmAverage } from "./evaluate";
import { compressed, Initialization } from "./Initialization";
import { Chart, Legend, ReportHeader, type ReportProps } from "./Report";
import { ms } from "./time";

const bytes = (n: number) => n >= 1e6 ? (n / 1e6).toFixed(2) + " MB" : Math.round(n / 1000) + " kB";

export function Comparison({ entries, dataset, setDataset }: ReportProps) {
  const results = useMemo(() => entries.flatMap(({ id, model }) =>
    model ? [{ id, timings: model.timings, time: warmAverage(model, dataset) }] : []
  ), [entries, dataset]);

  const chart = {
    results,
    description: () => "Initialization and downloads in this browser.",
    details: ({ id, timings }: typeof results[number]) => <Initialization id={id} timings={timings} />,
  };

  return (
    <>
      <ReportHeader title="Performance comparison" dataset={dataset} setDataset={setDataset}>
        Shorter bars are better. Each chart has its own scale. Both fastText modes share a download.
      </ReportHeader>
      <Legend>Open a row for the startup timeline and file breakdown.</Legend>
      <div className="charts">
        <Chart {...chart} title="Time per message" note="Average of ten warm passes over the selected set."
          value={r => r.time} format={n => n.toFixed(1) + " µs"} />
        <Chart {...chart} title="Startup" note="Wall time from first request until ready, including overlap."
          value={r => r.timings.totalMs} format={ms} />
        <Chart {...chart} title="Compressed size" note="WASM and weights with Brotli at build time."
          value={({ id }) => compressed(id).wasm + compressed(id).weights} format={bytes} />
        <Chart {...chart} title="Uncompressed size" note="WASM and weights after decompression."
          value={({ timings }) => timings.wasmBytes + timings.weightsBytes} format={bytes} />
      </div>
    </>
  );
}
