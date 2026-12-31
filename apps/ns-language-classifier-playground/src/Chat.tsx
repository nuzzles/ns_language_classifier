import { descriptions, groups, names, type Id, type ViewProps } from "./detectors";
import { ModelRow } from "./ModelRow";
import { useMemo, useRef, useState } from "react";
import { Trigrams, WordVotes } from "./Evidence";
import { displayName } from "./displayName";
import { ms } from "./time";

const languages = ["English", "French", "Persian"];
const examples = [
  ["Hey, are you free?", "English"],
  ["Bonjour, comment ça va ?", "French"],
  ["سلام خوبی؟", "Persian"],
  ["Je suis very tired", "Mixed"],
  ["ok", "Ambiguous"],
  ["gg wp", "Shorthand"],
  ["😂", "Non-linguistic"],
  ["salam khoobi", "Transliteration"],
  ["Hola amigo", "Unsupported"],
  ["zqxwvv", "Unknown"],
];

const explanations: Record<string, string> = {
  possible_transliteration: "Several words resemble Persian written with Latin letters.",
  unknown: "There’s too little evidence to identify the message.",
  unsupported: "The script or vocabulary suggests another language.",
  non_linguistic: "No words remain after filtering links, mentions, numbers and symbols.",
  shorthand: "All the words are common chat abbreviations.",
  ambiguous: "There’s too little distinctive text. Try adding a few words.",
  mixed: "Different words point to different languages.",
};

export function Chat({ entries, selected, onSelect }: ViewProps) {
  const input = useRef<HTMLTextAreaElement>(null);
  const [message, setMessage] = useState(examples[3][0]);
  const text = message.trim();
  const results = useMemo(() => entries.map(({ id, model, error }) => {
    if (!model || !text) return { id, error };
    const start = performance.now();
    const prediction = model.predict(text);
    return { id, prediction, duration: performance.now() - start };
  }), [entries, text]);
  const prediction = results.find(row => row.id === selected)?.prediction;
  const model = entries.find(entry => entry.id === selected)?.model;
  const grams = text ? model?.trigrams?.(text) ?? [] : [];

  function fill(text: string) {
    setMessage(text);
    input.current?.focus({ preventScroll: true });
  }

  return (
    <>
      <div className="pane composer">
        <div className="pane-title line">
          <label htmlFor="message">Chat message</label>
          <button id="clear" disabled={!message} onClick={() => fill("")}>Clear</button>
        </div>
        <textarea
          id="message" ref={input} dir="auto" rows={4} maxLength={1000}
          placeholder="Type a message…" spellCheck={false} autoComplete="off"
          autoCorrect="off" autoCapitalize="off" value={message}
          onChange={event => setMessage(event.target.value)}
        />
        <div className="models line">
          <label>Model
            <select value={selected} onChange={event => onSelect(event.target.value as Id)}>
              {Object.entries(groups).map(([group, models]) => (
                <optgroup key={group} label={group}>
                  {models.map(id => <option key={id} value={id}>{names[id]}</option>)}
                </optgroup>
              ))}
            </select>
          </label>
          <span>{message.length} / 1000</span>
        </div>
      </div>
      <div className="pane output">
        <h2 className="pane-title">Live predictions</h2>
        <table className="comparison" aria-label="Live predictions" aria-live="polite">
          <thead><tr><th>Model</th><th>Chat label</th><th>Time</th></tr></thead>
          <tbody>
            {results.map(({ id, prediction, duration, error }) => (
              <ModelRow key={id} id={id} selected={selected} onSelect={onSelect}>
                <td title={error}>{prediction ? displayName(prediction.label)
                  : error ? "Unavailable" : text ? "Loading…" : "Waiting for text"}</td>
                <td>{duration === undefined ? "—" : ms(duration)}</td>
              </ModelRow>
            ))}
          </tbody>
        </table>
      </div>
      <div className="pane samples">
        <h2 className="pane-title" id="examples">Try these examples</h2>
        <div id="samples" role="group" aria-labelledby="examples">
          {examples.map(([example, category]) => (
            <button key={example} aria-pressed={text === example} onClick={() => fill(example)}>
              <bdi>{example}</bdi><span>{category}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="pane inspector">
        <h2 className="pane-title line">
          {names[selected]}
          <span>{prediction && displayName(prediction.label)}</span>
        </h2>
        <p id="reason">
          {prediction ? explanations[prediction.label] ?? descriptions[selected]
            : text ? "" : "Type a message or try an example."}
        </p>
        <WordVotes languages={languages} prediction={prediction ?? null} />
        {grams.length > 0 && <Trigrams key={message} languages={languages} grams={grams} />}
      </div>
    </>
  );
}
