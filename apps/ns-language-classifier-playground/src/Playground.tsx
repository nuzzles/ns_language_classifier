import { useLanguageClassifier } from "ns-language-classifier";
import { useState, type KeyboardEvent } from "react";
import { Chat } from "./Chat";
import { Evaluation } from "./Evaluation";
import { Initialization } from "./Initialization";

const tabs = ["Playground", "Metrics", "Evaluation"] as const;

export function Playground() {
  const state = useLanguageClassifier({
    weightsUrl: `${import.meta.env.BASE_URL}ns-language-classifier/ngram.bin`,
  });
  const [active, setActive] = useState<typeof tabs[number]>("Playground");

  function navigate(event: KeyboardEvent<HTMLDivElement>) {
    const index = tabs.indexOf(active);
    let next;
    switch (event.key) {
      case "ArrowLeft": next = (index + tabs.length - 1) % tabs.length; break;
      case "ArrowRight": next = (index + 1) % tabs.length; break;
      case "Home": next = 0; break;
      case "End": next = tabs.length - 1; break;
      default: return;
    }
    event.preventDefault();
    setActive(tabs[next]);
    event.currentTarget.querySelectorAll("button")[next].focus();
  }

  return (
    <>
      <h1>Language classifier</h1>
      {state.status === "loading" && <p role="status">Loading WASM and weights…</p>}
      {state.status === "error" && (
        <p role="alert">{state.error.message} <button onClick={state.retry}>Retry</button></p>
      )}
      {state.status === "ready" && (
        <>
          <div role="tablist" aria-label="Classifier views" onKeyDown={navigate}>
            {tabs.map(tab => (
              <button
                key={tab} role="tab" id={tab} aria-controls={tab + "-panel"}
                aria-selected={active === tab} tabIndex={active === tab ? 0 : -1}
                onClick={() => setActive(tab)}
              >
                {tab}
              </button>
            ))}
          </div>
          <div role="tabpanel" id="Playground-panel" aria-labelledby="Playground" hidden={active !== "Playground"}>
            <Chat model={state.classifier} />
          </div>
          <div role="tabpanel" id="Metrics-panel" aria-labelledby="Metrics" tabIndex={0} hidden={active !== "Metrics"}>
            <Initialization timings={state.classifier.timings} />
          </div>
          <div role="tabpanel" id="Evaluation-panel" aria-labelledby="Evaluation" tabIndex={0} hidden={active !== "Evaluation"}>
            {active === "Evaluation" && <Evaluation model={state.classifier} />}
          </div>
        </>
      )}
    </>
  );
}
