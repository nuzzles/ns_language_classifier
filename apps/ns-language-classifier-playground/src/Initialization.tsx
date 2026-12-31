import type { LoadTimings, NetworkTiming } from "ns-language-classifier";
import { ms } from "./time";

function rate(network?: NetworkTiming) {
  if (network?.cached) return "Cached";
  if (!network?.transferMs || !network.encodedBytes) return "—";
  return (network.encodedBytes / network.transferMs / 1000).toFixed(1);
}

export function Initialization({ timings }: { timings: LoadTimings }) {
  const { wasmMs, compileMs, instantiateMs, initializeMs, totalMs, wasmReused } = timings;
  const files = [
    { name: "WASM", bytes: timings.wasmBytes, network: timings.wasmNetwork, reused: wasmReused },
    { name: "Weights", bytes: timings.weightsBytes, network: timings.weightsNetwork },
  ];
  const steps = [
    { label: "Compile WASM", duration: compileMs, end: wasmMs - instantiateMs, reused: wasmReused },
    { label: "Instantiate WASM", duration: instantiateMs, end: wasmMs, reused: wasmReused },
    { label: "Initialize weights", duration: initializeMs, end: totalMs },
  ];
  const percent = (time: number) => totalMs ? `${100 * time / totalMs}%` : "0%";

  return (
    <section id="startup" aria-labelledby="initialization">
      <div className="line">
        <h2 id="initialization">Initialization</h2>
        <strong>{ms(totalMs)} wall clock</strong>
      </div>
      <table aria-label="File downloads">
        <thead>
          <tr>
            <th>File</th>
            <th title="Uncompressed file size">Size</th>
            <th title="Time from request start to the first byte">First byte</th>
            <th title="Time from the first byte to the last">Transfer</th>
            <th title="Response body size before decompression divided by transfer time">MB/s</th>
          </tr>
        </thead>
        <tbody>
          {files.map(({ name, bytes, network, reused }) => (
            <tr key={name}>
              <th scope="row">{name}</th>
              <td title={`${bytes.toLocaleString()} bytes uncompressed`}>{(bytes / 1000).toFixed(1)} kB</td>
              <td>{network ? ms(network.firstByteMs) : "—"}</td>
              <td>{network ? ms(network.transferMs) : "—"}</td>
              <td>{reused ? "Reused" : rate(network)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <dl>
        {steps.map(({ label, duration, end, reused }) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd className="track" aria-hidden="true">
              <div style={{ marginLeft: percent(end - duration), width: percent(duration) }} />
            </dd>
            <dd>{reused ? "Reused" : ms(duration)}</dd>
          </div>
        ))}
      </dl>
      <p>WASM can compile during download. Sizes are uncompressed.</p>
    </section>
  );
}
