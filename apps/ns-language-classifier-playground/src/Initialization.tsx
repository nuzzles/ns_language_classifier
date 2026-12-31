import type { LoadTimings, NetworkTiming } from "ns-language-classifier";
import { type Id, names } from "./detectors";
import { ms } from "./time";

declare const __BROTLI_BYTES__: Record<Exclude<Id, "restricted">, { wasm: number; weights: number }>;

export function compressed(id: Id) {
  return __BROTLI_BYTES__[id === "restricted" ? "fasttext" : id];
}

export function size(bytes?: number) {
  return bytes ? <span title={`${bytes.toLocaleString()} bytes`}>{(bytes / 1000).toFixed(1)} kB</span> : "—";
}

function rate(network?: NetworkTiming) {
  if (network?.cached) return "Cached";
  if (!network?.transferMs || !network.encodedBytes) return "—";
  return (network.encodedBytes / network.transferMs / 1000).toFixed(1);
}

export function Initialization({ timings, id }: { timings: LoadTimings; id: Id }) {
  const { wasmMs, compileMs, instantiateMs, initializeMs, totalMs, wasmReused } = timings;
  const brotli = compressed(id);
  const embedded = id === "lingua";
  const files = [
    { name: "WASM", bytes: timings.wasmBytes, compressed: brotli.wasm, network: timings.wasmNetwork, reused: wasmReused },
    ...(embedded ? [] : [
      { name: "Weights", bytes: timings.weightsBytes, compressed: brotli.weights, network: timings.weightsNetwork },
    ]),
  ];
  const wasmBody = timings.wasmNetwork?.encodedBytes;
  const weightsBody = timings.weightsNetwork?.encodedBytes;
  const steps = [
    { label: "Compile WASM", duration: compileMs, end: wasmMs - instantiateMs, reused: wasmReused },
    { label: "Instantiate WASM", duration: instantiateMs, end: wasmMs, reused: wasmReused },
    { label: embedded ? "Initialize model" : "Initialize weights", duration: initializeMs, end: totalMs },
  ];
  // All lanes share the same origin. Streaming compilation can start before the last byte arrives.
  const percent = (time: number) => totalMs ? `${100 * time / totalMs}%` : "0%";

  return (
    <section id="startup" aria-labelledby="initialization">
      <h2 id="initialization">Initialization · {names[id]}</h2>
      <div className="legend">
        <span className="wait">Waiting for first byte</span>
        <span className="transfer">Download</span>
        <span className="work">Processing</span>
      </div>
      <dl>
        {files.map(({ name, network, reused }) => (
          <div key={name}>
            <dt>{name} request</dt>
            <dd className="track" aria-hidden="true">
              {network && (
                <>
                  <span className="wait" style={{ marginLeft: percent(network.startMs), width: percent(network.firstByteMs) }} />
                  <span className="transfer" style={{ width: percent(network.transferMs) }} />
                </>
              )}
            </dd>
            <dd>{network ? ms(network.firstByteMs + network.transferMs) : reused ? "Reused" : "—"}</dd>
          </div>
        ))}
        {steps.map(({ label, duration, end, reused }) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd className="track" aria-hidden="true">
              <span className="work" style={{ marginLeft: percent(end - duration), width: percent(duration) }} />
            </dd>
            <dd>{reused ? "Reused" : ms(duration)}</dd>
          </div>
        ))}
        <div className="total">
          <dt>Wall clock</dt>
          <dd className="track" aria-hidden="true" />
          <dd>{ms(totalMs)}</dd>
        </div>
      </dl>
      <p>{embedded ? "Lingua embeds its weights in WASM. Initialization prepares the three languages." :
        "Both files load in parallel. Initialization copies and validates the model."} WASM can compile during transfer.</p>
      <h2>Downloads</h2>
      <table aria-label="File downloads">
        <thead>
          <tr>
            <th>File</th>
            <th title="Time from request start to the first byte">First byte</th>
            <th title="Time from the first byte to the last">Download</th>
            <th title="Response body size before decompression divided by transfer time">MB/s</th>
          </tr>
        </thead>
        <tbody>
          {files.map(({ name, network, reused }) => (
            <tr key={name}>
              <th scope="row">{name}</th>
              <td>{network ? ms(network.firstByteMs) : "—"}</td>
              <td>{network ? ms(network.transferMs) : "—"}</td>
              <td>{reused ? "Reused" : rate(network)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>Download measures time from the first byte to the last.</p>
      <h2>File sizes</h2>
      <table aria-label="File sizes">
        <thead>
          <tr>
            <th>File</th>
            <th>Response</th>
            <th>Brotli</th>
            <th>Uncompressed</th>
          </tr>
        </thead>
        <tbody>
          {files.map(({ name, bytes, compressed, network }) => (
            <tr key={name}>
              <th scope="row">{name}</th>
              <td>{size(network?.encodedBytes)}</td>
              <td>{size(compressed)}</td>
              <td>{size(bytes)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">Total</th>
            <td>{size(embedded ? wasmBody : wasmBody && weightsBody ? wasmBody + weightsBody : undefined)}</td>
            <td>{size(brotli.wasm + brotli.weights)}</td>
            <td>{size(timings.wasmBytes + timings.weightsBytes)}</td>
          </tr>
        </tfoot>
      </table>
      <p>Response shows the body size before decompression, even for cached files. Brotli shows the compressed size measured at build time using quality 11.</p>
      {embedded ? (
        <p><a href={import.meta.env.BASE_URL + "ns-language-classifier/LICENSE-lingua.txt"}>Lingua · Apache 2.0</a></p>
      ) : id === "fasttext" || id === "restricted" ? (
        <p>Both rankings share this load. <a href={import.meta.env.BASE_URL + "ns-language-classifier/fasttext-credits.txt"}>fastText weights · CC BY-SA 3.0</a>
          {" · "}<a href={import.meta.env.BASE_URL + "ns-language-classifier/LICENSE-fasttext.txt"}>Library license</a></p>
      ) : (
        <p><a href={`${import.meta.env.BASE_URL}ns-language-classifier/CREDITS.txt`}>Persian vocabulary credits · Tatoeba (CC BY 2.0 FR)</a></p>
      )}
    </section>
  );
}
