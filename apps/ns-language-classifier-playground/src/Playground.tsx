import { useState, type KeyboardEvent } from "react";
import { Chat } from "./Chat";
import { Evaluation } from "./Evaluation";
import { ids, useDetectors, type Id } from "./detectors";

const tabs = ["Playground", "Evaluation"] as const;

export function Playground() {
  const params = new URLSearchParams(location.search);
  const [selected, setSelected] = useState<Id>(() => ids.find(id => id === params.get("model")) ?? "classifier");
  const { entries, retry } = useDetectors();
  const [active, setActive] = useState<typeof tabs[number]>(params.has("evaluation") ? "Evaluation" : "Playground");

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

  const ready = entries.filter(entry => entry.model).length;
  const props = { entries, selected, onSelect: setSelected };
  return (
    <>
      <header>
        <h1>Netspeak Chat</h1>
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
        <span className="status" data-ready={ready === ids.length} role="status">
          {ready}/{ids.length} ready
        </span>
        <a href="https://github.com/nuzzles/ns_language_classifier">Source ↗</a>
      </header>
      {entries.some(entry => entry.error) && (
        <p role="alert">Some models failed to load. <button onClick={retry}>Retry</button></p>
      )}
      <div role="tabpanel" id="Playground-panel" aria-labelledby="Playground" hidden={active !== "Playground"}>
        <Chat {...props} />
      </div>
      <div role="tabpanel" id="Evaluation-panel" aria-labelledby="Evaluation" tabIndex={0} hidden={active !== "Evaluation"}>
        {active === "Evaluation" && <Evaluation {...props} />}
      </div>
    </>
  );
}
