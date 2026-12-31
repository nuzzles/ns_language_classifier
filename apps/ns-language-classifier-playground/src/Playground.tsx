import { useLanguageClassifier, type LoadTimings } from "ns-language-classifier";
import { Chat } from "./Chat";
import { ms } from "./time";

export function Playground() {
  const state = useLanguageClassifier();
  return (
    <>
      <h1>Language classifier</h1>
      {state.status === "loading" && <p role="status">Loading WASM and weights…</p>}
      {state.status === "error" && (
        <p role="alert">{state.error.message} <button onClick={state.retry}>Retry</button></p>
      )}
      {state.status === "ready" && (
        <>
          <Startup timings={state.classifier.timings} />
          <Chat model={state.classifier} />
        </>
      )}
    </>
  );
}

function Startup({ timings }: { timings: LoadTimings }) {
  const { wasmMs, weightsMs, initializeMs, totalMs } = timings;
  return (
    <div id="startup">
      <strong>Ready in {ms(totalMs)}</strong>
      <span>WASM and weights load in parallel.</span>
      <dl>
        <div><dt>WASM + compile</dt><dd>{ms(wasmMs)}</dd></div>
        <div><dt>Weights</dt><dd>{ms(weightsMs)}</dd></div>
        <div><dt>Initialize</dt><dd>{ms(initializeMs)}</dd></div>
      </dl>
    </div>
  );
}
