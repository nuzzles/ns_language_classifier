import { useMemo } from "react";
import { warmAverage } from "./evaluate";
import { compressed, Initialization } from "./Initialization";
import { Chart, ReportHeader, type ReportProps } from "./Report";
import { ms } from "./time";

const bytes = (n: number) => n >= 1e6 ? (n / 1e6).toFixed(2) + " MB" : Math.round(n / 1000) + " kB";

export function Comparison({ entries, dataset, setDataset }: ReportProps) {
  const results = useMemo(() => entries.map(({ id, model }) => ({
    id, timings: model.timings, time: warmAverage(model, dataset),
  })), [entries, dataset]);

  const chart = {
    results,
    description: () => "Initialization and downloads in this browser.",
    details: ({ id, timings }: typeof results[number]) => <Initialization id={id} timings={timings} />,
  };

  return (
    <>
      <ReportHeader dataset={dataset} setDataset={setDataset} />
      <div className="charts">
        <Chart {...chart} title="Time per message" note="Mean of 10 warm passes"
          value={r => r.time} format={n => n.toFixed(1) + " µs"} />
        <Chart {...chart} title="Startup" note="First request to ready · fastText shares one download"
          value={r => r.timings.totalMs} format={ms} />
        <Chart {...chart} title="Compressed size" note="WASM + weights · Brotli"
          value={({ id }) => compressed(id).wasm + compressed(id).weights} format={bytes} />
        <Chart {...chart} title="Uncompressed size" note="WASM + weights · raw"
          value={({ timings }) => timings.wasmBytes + timings.weightsBytes} format={bytes} />
      </div>
    </>
  );
}
