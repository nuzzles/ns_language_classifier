import type { ReactNode } from "react";
import { compressed } from "./Initialization";
import { groups, names, origin, type Detector, type Id, type ViewProps } from "./detectors";
import { displayName } from "./displayName";
import type { evaluate } from "./evaluate";
import { ms } from "./time";

export type Result = {
  id: Id;
  model: Detector;
  stats: ReturnType<typeof evaluate>;
  time: number;
};

type Props = Omit<ViewProps, "entries"> & { results: Result[] };

function Chart({ results, selected, onSelect, title, note, value, format, limit, tone }: Props & {
  title: string;
  note: string;
  value: (row: Result) => number;
  format: (amount: number, row: Result) => ReactNode;
  limit?: number;
  tone?: string;
}) {
  const max = limit ?? Math.max(...results.map(value));
  return (
    <figure className={tone}>
      <figcaption>{title}</figcaption>
      <p>{note}</p>
      {results.map(row => {
        const amount = value(row);
        return (
          <button key={row.id} className="bar-row" aria-pressed={selected === row.id} onClick={() => onSelect(row.id)}>
            <span data-origin={origin(row.id)} title={origin(row.id)}>{names[row.id]}</span>
            <span className="track" aria-hidden="true">
              <span style={{ width: max ? `${100 * amount / max}%` : 0 }} />
            </span>
            <span>{format(amount, row)}</span>
          </button>
        );
      })}
    </figure>
  );
}

const percent = (ratio: number) => (100 * ratio).toFixed(1) + "%";
const bytes = (n: number) => n >= 1e6 ? (n / 1e6).toFixed(2) + " MB" : Math.round(n / 1000) + " kB";

export function Metrics(props: Props) {
  const { results, selected, onSelect } = props;
  const labels = results[0].stats.labels;
  return (
    <>
      <div className="charts">
        <Chart {...props} title="Correct chat labels" note="Higher is better across all ten labels." tone="accuracy"
          value={({ stats }) => stats.correct / stats.total} limit={1}
          format={(v, { stats }) => <>{stats.correct}/{stats.total} · {percent(v)}</>} />
        <Chart {...props} title="Wrong language hints" note="Incorrect English, French or Persian hints out of all hints." tone="errors"
          value={({ stats }) => stats.wrongHints}
          format={(v, { stats }) => `${v} of ${stats.offered} hints`} />
      </div>
      <h2>Correct by label</h2>
      <p>Brighter cells mean more correct answers. Select a model to inspect its mistakes and startup below.</p>
      <table className="heatmap" aria-label="Correct by label">
        <thead>
          <tr>
            <th scope="row">Source</th>
            {Object.keys(groups).map(group => {
              const count = results.filter(({ id }) => origin(id) === group).length;
              return count > 0 && <th key={group} data-origin={group} colSpan={count}>{group}</th>;
            })}
          </tr>
          <tr>
            <th>Expected</th>
            {results.map(({ id }) => (
              <th key={id} scope="col">
                <button aria-pressed={selected === id} onClick={() => onSelect(id)}>{names[id]}</button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {labels.map(({ label }, i) => (
            <tr key={label}>
              <th scope="row">{displayName(label)}</th>
              {results.map(({ id, stats }) => {
                const { correct, expected, recall } = stats.labels[i];
                return (
                  <td key={id} style={{ backgroundColor: `rgba(79, 220, 181, ${recall ** 2})`,
                    color: recall >= 0.72 ? "#081f1b" : "inherit" }}>
                    {correct}/{expected}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <h2>Speed and size</h2>
      <p>Shorter bars are better. Each graph uses its own scale. Both fastText modes share one download.</p>
      <div className="charts">
        <Chart {...props} title="Time per message" note="Average of ten warm passes in this browser."
          value={r => r.time} format={n => n.toFixed(1) + " µs"} />
        <Chart {...props} title="Startup" note="From the first request until ready, including overlap."
          value={r => r.model.timings.totalMs} format={ms} />
        <Chart {...props} title="Compressed size" note="WASM and weights with Brotli at build time."
          value={({ id }) => compressed(id).wasm + compressed(id).weights} format={bytes} />
        <Chart {...props} title="Uncompressed size" note="WASM and weights after decompression."
          value={({ model }) => model.timings.wasmBytes + model.timings.weightsBytes} format={bytes} />
      </div>
    </>
  );
}
