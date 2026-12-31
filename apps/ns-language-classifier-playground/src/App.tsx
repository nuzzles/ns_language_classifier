import type { Classifier, Prediction, Trigram } from "@nuzzles/ns-language-classifier-wasm";
import { Fragment, useRef, useState } from "react";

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

function displayName(label: string) {
  if (label === "possible_transliteration") return "Possible transliterated Persian";
  if (label === "mixed") return "Mixed languages";
  if (label === "unsupported") return "Unsupported language";
  if (label === "non_linguistic") return "Non-linguistic";
  return label[0].toUpperCase() + label.slice(1);
}

function analyze(model: Classifier, message: string) {
  const text = message.trim();
  if (!text) return { message, prediction: null, time: "", grams: [] };

  const start = performance.now();
  const prediction = model.predict(text);
  const elapsed = performance.now() - start;
  const time = (elapsed < 0.1 ? "< 0.1" : elapsed.toFixed(1)) + " ms";
  return { message, prediction, time, grams: model.trigrams(text) };
}

export function App({ model }: { model: Classifier }) {
  const input = useRef<HTMLTextAreaElement>(null);
  const [result, setResult] = useState(() => analyze(model, examples[1]));
  const { message, prediction, time, grams } = result;
  const languages = model.languages.map(displayName);

  function fill(text: string) {
    setResult(analyze(model, text));
    input.current?.focus({ preventScroll: true });
  }

  return (
    <>
      <h1>Language classifier</h1>
      <div className="line">
        <label htmlFor="message">Chat message</label>
        <button id="clear" disabled={!message} onClick={() => fill("")}>Clear</button>
      </div>
      <textarea
        id="message" ref={input} dir="auto" rows={3} maxLength={1000}
        placeholder="Type a message…" spellCheck={false} autoComplete="off"
        autoCorrect="off" autoCapitalize="off" value={message}
        onChange={event => setResult(analyze(model, event.target.value))}
      />
      <div className="line hint">
        <strong id="label" role="status">
          {prediction ? displayName(prediction.label) : "Waiting for text"}
        </strong>
        <span id="time">{time}</span>
      </div>
      <p id="reason">{prediction ? explanations[prediction.label] : "Type a message or try an example."}</p>
      <h2 id="examples">Try these examples</h2>
      <div id="samples" role="group" aria-labelledby="examples">
        {examples.map(text => (
          <button key={text} dir="auto" aria-pressed={message.trim() === text} onClick={() => fill(text)}>
            {text}
          </button>
        ))}
      </div>
      <WordVotes languages={languages} prediction={prediction} />
      {grams.length > 0 && <Trigrams key={message} languages={languages} grams={grams} />}
    </>
  );
}

function WordVotes({ languages, prediction }: { languages: string[]; prediction: Prediction | null }) {
  // Words can abstain, so the bars may add up to less than 100%.
  const words = prediction?.words ?? 0;
  return (
    <section>
      <h2>Word votes</h2>
      <div id="votes">
        {languages.map((name, i) => {
          const votes = prediction?.votes[i] ?? 0;
          const width = words ? `${100 * votes / words}%` : "0%";
          return (
            <Fragment key={name}>
              <span>{name}</span>
              <div className="track"><div style={{ width }} /></div>
              <strong>{words ? `${votes} of ${words}` : "0"}</strong>
            </Fragment>
          );
        })}
      </div>
    </section>
  );
}

function Trigrams({ languages, grams }: { languages: string[]; grams: Trigram[] }) {
  const [selected, setSelected] = useState(0);
  return (
    <section id="evidence">
      <h2>Trigrams</h2>
      <p>Select three adjacent characters to compare their counts in the training data.</p>
      <div id="grams" role="group" aria-label="Trigrams">
        {grams.map((gram, i) => (
          <button key={i} dir="auto" aria-pressed={i === selected} onClick={() => setSelected(i)}>
            {gram.text}
          </button>
        ))}
      </div>
      <p id="counts" aria-live="polite">
        {languages.map((name, i) => `${name} ${grams[selected].counts[i]}`).join("  ·  ")}
      </p>
    </section>
  );
}
