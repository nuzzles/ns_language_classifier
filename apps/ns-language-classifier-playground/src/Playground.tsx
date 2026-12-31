import { useLanguageClassifier } from "ns-language-classifier";
import { Chat } from "./Chat";
import { Initialization } from "./Initialization";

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
          <Initialization timings={state.classifier.timings} />
          <Chat model={state.classifier} />
        </>
      )}
    </>
  );
}
