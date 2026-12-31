import type { Classifier } from "ns-language-classifier";
import { useRef, useState } from "react";
import { Trigrams, WordVotes } from "./Evidence";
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
  const time = `Prediction ${ms(performance.now() - start)}`;
  return { message, prediction, time, grams: model.trigrams(text) };
}

export function Chat({ model }: { model: Classifier }) {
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
