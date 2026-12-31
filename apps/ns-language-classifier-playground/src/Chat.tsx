import { descriptions, names, type ViewProps } from "./detectors";
import { ModelRow } from "./ModelRow";
import { useRef, useState } from "react";
import { Trigrams, WordVotes } from "./Evidence";
import { displayName } from "./displayName";
import { ms } from "./time";

const examples = [
  "Hey, are you free?", "Bonjour, comment ça va ?", "سلام خوبی؟", "Je suis very tired",
  "ok", "gg wp", "😂", "salam khoobi", "Hola amigo", "zqxwvv",
];

const explanations: Record<string, string> = {
  possible_transliteration: "Several words resemble Persian written with Latin letters.",
  unknown: "Too few fragments match the training data.",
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
  const compare = entries.length > 1;
  const chat = entries.find(entry => entry.id === "classifier")?.model?.chat;
  const start = performance.now();
  const prediction = text && chat ? chat.predict(text) : null;
  const chatTime = performance.now() - start;
  const results = entries.flatMap(({ id, model }) => {
    if (!model || !text) return [];
    const before = performance.now();
    const label = model.chat ? prediction!.label : model.predict(text).label;
    return [{ id, label, duration: model.chat ? chatTime : performance.now() - before }];
  });
  const current = results.find(row => row.id === selected);
  const languages = chat?.languages.map(displayName) ?? [];
  const grams = text && chat ? chat.trigrams(text) : [];
  const reason = selected === "classifier" && prediction ? explanations[prediction.label] : undefined;
  const explanation = reason ?? descriptions[selected];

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
      {compare && text ? (
        <table className="comparison" aria-label="Live predictions" aria-live="polite">
          <thead><tr><th>Model</th><th>Prediction</th><th>Time</th></tr></thead>
          <tbody>
            {results.map(({ id, label, duration }) => (
              <ModelRow key={id} id={id} selected={selected} onSelect={onSelect}>
                <td>{displayName(label)}</td><td>{ms(duration)}</td>
              </ModelRow>
            ))}
          </tbody>
        </table>
      ) : (
        <div className="line hint">
          <strong id="label" role="status">
            {current ? displayName(current.label) : text ? "Loading…" : "Waiting for text"}
          </strong>
          {current && <span id="time">Prediction {ms(current.duration)}</span>}
        </div>
      )}
      <p id="reason">
        {text && compare && <strong>{names[selected]} · </strong>}
        {text ? explanation : "Type a message or try an example."}
      </p>
      <h2 id="examples">Try these examples</h2>
      <div id="samples" role="group" aria-labelledby="examples">
        {examples.map(text => (
          <button key={text} dir="auto" aria-pressed={message.trim() === text} onClick={() => fill(text)}>
            {text}
          </button>
        ))}
      </div>
      {chat && (
        <>
          {compare && <h2 className="evidence-title">N-gram evidence</h2>}
          <WordVotes languages={languages} prediction={prediction} />
        </>
      )}
      {grams.length > 0 && <Trigrams key={message} languages={languages} grams={grams} />}
    </>
  );
}
