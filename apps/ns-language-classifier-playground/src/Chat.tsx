import { descriptions, ids, names, type Id, type ViewProps } from "./detectors";
import { ModelRow } from "./ModelRow";
import { useMemo, useRef, useState } from "react";
import { Trigrams, WordVotes } from "./Evidence";
import { displayName } from "./displayName";
import { ms } from "./time";

const languages = ["English", "French", "Persian"];
const examples = [
  "Hey, are you free?", "Bonjour, comment ça va ?", "سلام خوبی؟", "Je suis very tired",
  "ok", "gg wp", "😂", "salam khoobi", "Hola amigo", "zqxwvv",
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
  const [message, setMessage] = useState(examples[1]);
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
      <div className="line">
        <label htmlFor="message">Chat message</label>
        <button id="clear" disabled={!message} onClick={() => fill("")}>Clear</button>
      </div>
      <textarea
        id="message" ref={input} dir="auto" rows={3} maxLength={1000}
        placeholder="Type a message…" spellCheck={false} autoComplete="off"
        autoCorrect="off" autoCapitalize="off" value={message}
        onChange={event => setMessage(event.target.value)}
      />
      <div className="models line">
        <label>Model
          <select value={selected} onChange={event => onSelect(event.target.value as Id)}>
            {ids.map(id => <option key={id} value={id}>{names[id]}</option>)}
          </select>
        </label>
        <span>Select a model to see its word votes</span>
      </div>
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
      <p id="reason">
        {prediction ? explanations[prediction.label] ?? descriptions[selected]
          : text ? "" : "Type a message or try an example."}
      </p>
      <h2 id="examples">Try these examples</h2>
      <div id="samples" role="group" aria-labelledby="examples">
        {examples.map(text => (
          <button key={text} dir="auto" aria-pressed={message.trim() === text} onClick={() => fill(text)}>
            {text}
          </button>
        ))}
      </div>
      <WordVotes model={names[selected]} languages={languages} prediction={prediction ?? null} />
      {grams.length > 0 && <Trigrams key={message} languages={languages} grams={grams} />}
    </>
  );
}
