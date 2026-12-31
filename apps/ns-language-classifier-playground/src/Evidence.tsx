import type { Prediction, Trigram } from "ns-language-classifier";
import { Fragment, useState } from "react";
import type { Detector } from "./detectors";
import { displayName } from "./displayName";

const languages = ["English", "French", "Persian"];
const explanations: Record<string, string> = {
  possible_transliteration: "Several words resemble Persian written with Latin letters.",
  unknown: "There’s too little evidence to identify the message.",
  unsupported: "The script or vocabulary suggests another language.",
  non_linguistic: "No words remain after filtering links, mentions, numbers and symbols.",
  shorthand: "All the words are common chat abbreviations.",
  ambiguous: "There’s too little distinctive text. Try adding a few words.",
  mixed: "Different words point to different languages.",
};

export function Evidence({ model, text, prediction, time }: {
  model: Detector;
  text: string;
  prediction: Prediction;
  time: string;
}) {
  const grams = model.trigrams?.(text) ?? [];
  return (
    <>
      <section className="panel p-4">
        <p className="mb-4 max-h-28 overflow-auto whitespace-pre-wrap wrap-anywhere" dir="auto">{text}</p>
        <div className="flex items-center justify-between gap-2">
          <span className="label" data-label={prediction.label}>{displayName(prediction.label)}</span>
          <span className="font-mono text-xs text-muted-foreground">{time}</span>
        </div>
        {explanations[prediction.label] && <p className="note mt-3">{explanations[prediction.label]}</p>}
      </section>
      <WordVotes prediction={prediction} />
      {grams.length > 0 && <Trigrams key={text} grams={grams} />}
    </>
  );
}

function WordVotes({ prediction }: { prediction: Prediction }) {
  // Words can abstain, so the bars may add up to less than 100%.
  const words = prediction.words;
  return (
    <section>
      <h2>Word votes</h2>
      <div id="votes">
        {languages.map((name, i) => {
          const votes = prediction.votes[i];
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

function Trigrams({ grams }: { grams: Trigram[] }) {
  const [selected, setSelected] = useState(0);
  return (
    <section id="evidence">
      <h2>Trigrams</h2>
      <p className="note">Select three adjacent characters to compare their counts in the training data.</p>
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
