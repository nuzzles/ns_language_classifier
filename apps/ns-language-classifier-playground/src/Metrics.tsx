import { compressed, Initialization, size } from "./Initialization";
import { ModelRow } from "./ModelRow";
import type { ViewProps } from "./detectors";
import { ms } from "./time";

export function Metrics({ entries, selected, onSelect }: ViewProps) {
  const current = entries.find(entry => entry.id === selected)?.model;
  return (
    <>
      {entries.length > 1 && (
        <>
          <table className="comparison" aria-label="Model startup">
            <thead><tr><th>Model</th><th>Wall clock</th><th>Brotli</th><th>Raw</th></tr></thead>
            <tbody>
              {entries.map(({ id, model }) => {
                if (!model) return null;
                const { totalMs, wasmBytes, weightsBytes } = model.timings;
                const { wasm, weights } = compressed(id);
                return (
                  <ModelRow key={id} id={id} selected={selected} onSelect={onSelect}>
                    <td>{ms(totalMs)}</td><td>{size(wasm + weights)}</td><td>{size(wasmBytes + weightsBytes)}</td>
                  </ModelRow>
                );
              })}
            </tbody>
          </table>
          <p className="note">Select a model for its timeline. Both fastText rows share one download.
            Times start at each model’s first load and can overlap. Cached files can load faster.</p>
        </>
      )}
      {current && <Initialization id={selected} timings={current.timings} />}
    </>
  );
}
