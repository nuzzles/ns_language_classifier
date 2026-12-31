import { useState, type KeyboardEvent } from "react";
import { Chat } from "./Chat";
import { Evaluation } from "./Evaluation";
import { Metrics } from "./Metrics";
import { ids, names, useDetectors, type Id } from "./detectors";

const tabs = ["Playground", "Metrics", "Evaluation"] as const;

export function Playground() {
  const params = new URLSearchParams(location.search);
  const [selected, setSelected] = useState<Id>(() => ids.find(id => id === params.get("model")) ?? "classifier");
  const [compare, setCompare] = useState(() => params.has("compare"));
  const { entries, retry } = useDetectors(selected, compare);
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

  const props = { entries, selected, onSelect: setSelected };
  return (
    <>
      <h1>Language classifier</h1>
      <div className="models line">
        <label>Model
          <select value={selected} onChange={event => setSelected(event.target.value as Id)}>
            {ids.map(id => <option key={id} value={id}>{names[id]}</option>)}
          </select>
        </label>
        <button aria-pressed={compare} onClick={() => setCompare(!compare)}>
          {compare ? "Show one" : "Compare all"}
        </button>
      </div>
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
      {entries.filter(entry => !entry.model).map(({ id, error }) => error
        ? <p role="alert" key={id}>{names[id]} · {error} <button onClick={retry}>Retry</button></p>
        : <p role="status" key={id}>Loading {names[id]}…</p>)}
      <div role="tabpanel" id="Playground-panel" aria-labelledby="Playground" hidden={active !== "Playground"}>
        <Chat {...props} />
      </div>
      <div role="tabpanel" id="Metrics-panel" aria-labelledby="Metrics" tabIndex={0} hidden={active !== "Metrics"}>
        {active === "Metrics" && <Metrics {...props} />}
      </div>
      <div role="tabpanel" id="Evaluation-panel" aria-labelledby="Evaluation" tabIndex={0} hidden={active !== "Evaluation"}>
        {active === "Evaluation" && <Evaluation {...props} />}
      </div>
    </>
  );
}
