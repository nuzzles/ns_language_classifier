import type { Prediction, Trigram } from "ns-language-classifier";
import { Fragment, useState } from "react";

export function WordVotes({ model, languages, prediction }: { model: string; languages: string[]; prediction: Prediction | null }) {
  // Words can abstain, so the bars may add up to less than 100%.
  const words = prediction?.words ?? 0;
  return (
    <section>
      <h2>Word votes · {model}</h2>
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

export function Trigrams({ languages, grams }: { languages: string[]; grams: Trigram[] }) {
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
