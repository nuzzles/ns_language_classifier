import { decide, languages, type Language } from "ns-language-classifier/policy";
import type { Prediction, Trigram } from "ns-language-classifier";
import { Fragment, useState } from "react";
import type { Detector } from "./detectors";
import { displayName, title } from "./displayName";

const languageNames = languages.map(title);
const explanations: Record<string, string> = {
  transliteration: "A distinctive spelling or combination of words matches Persian written in Latin letters. These hints are separate from word votes.",
  unknown_language: "There’s too little evidence to identify the message.",
  unsupported_language: "The script or vocabulary suggests another language.",
  non_linguistic: "No words remain after filtering links, mentions, numbers and symbols.",
  shorthand: "All the words are common chat abbreviations.",
  ambiguous_text: "There’s too little distinctive text. Try adding a few words.",
  mixed_text: "Different words point to different languages.",
};

export function Evidence({ model, text, prediction, time, target }: {
  target: Language;
  model: Detector;
  text: string;
  prediction: Prediction;
  time: string;
}) {
  const { label } = prediction;
  const action = decide(prediction, target);
  const candidate = label.value === target ? "allow" : "block";
  const score = prediction.calibration;
  const minimum = score?.[candidate] ?? null;
  const explanation = explanations[label.kind === "transliteration" ? label.kind : label.value];
  const grams = model.trigrams?.(text) ?? [];
  return (
    <>
      <section className="panel p-4">
        <p className="mb-4 max-h-28 overflow-auto whitespace-pre-wrap wrap-anywhere" dir="auto">{text}</p>
        <div className="flex items-center justify-between gap-2">
          <span className="label" data-label={label.value}>{displayName(prediction.label)}</span>
          <span className="font-mono text-xs text-muted-foreground">{time}</span>
        </div>
        <p className="mt-3 text-sm" data-action={action}>
          {action === "block" ? "Block · Please write in " + title(target) + "." :
            action === "review" ? "Review · Check with the translation service." : "Allow · Ready to send"}
        </p>
        {score && <p className="note mt-2">
          Language confidence {(score.confidence / 100).toFixed(2)}% · {score.samples.toLocaleString()} calibration examples
          <br />{title(candidate)} threshold {minimum === null ? "disabled" : (minimum / 100).toFixed(2) + "%"}
        </p>}
        {explanation && <p className="note mt-1">{explanation}</p>}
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
        {languageNames.map((name, i) => {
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
      <p className="note">Select three adjacent characters to compare their learned weights. Positive values favor a language.</p>
      <div id="grams" role="group" aria-label="Trigrams">
        {grams.map((gram, i) => (
          <button key={i} dir="auto" aria-pressed={i === selected} onClick={() => setSelected(i)}>
            {gram.text}
          </button>
        ))}
      </div>
      <p id="weights" aria-live="polite">
        {languageNames.map((name, i) => `${name} ${grams[selected].weights[i].toFixed(2)}`).join("  ·  ")}
      </p>
    </section>
  );
}
