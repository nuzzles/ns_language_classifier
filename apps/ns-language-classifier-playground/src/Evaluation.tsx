import { useMemo, useState } from "react";
import { names, type ViewProps } from "./detectors";
import { displayName } from "./displayName";
import { evaluate, warmAverage, type Dataset } from "./evaluate";
import { Initialization } from "./Initialization";
import { Origin } from "./ModelRow";
import { Metrics, type Result } from "./Metrics";

export function Evaluation({ entries, selected, onSelect }: ViewProps) {
  const [dataset, setDataset] = useState<Dataset>("holdout");
  // Benchmark once after the downloads settle. Timing partial results on each
  // arrival would block other models from initializing on the main thread.
  const results = useMemo(() => {
    if (entries.some(entry => !entry.model && !entry.error)) return [];
    return entries.flatMap(({ id, model }) => {
      if (!model) return [];
      const stats = evaluate(model, dataset);
      return [{ id, model, stats, time: warmAverage(model, dataset) }];
    });
  }, [entries, dataset]);
  const current = results.find(row => row.id === selected);
  const pending = entries.filter(entry => !entry.model && !entry.error);
  return (
    <section id="evaluation" aria-label="Evaluation results">
      <div className="line">
        <h2>Chat evaluation</h2>
        <select aria-label="Evaluation dataset" value={dataset}
          onChange={event => setDataset(event.target.value as Dataset)}>
          <option value="holdout">Held-out set</option>
          <option value="development">Development set</option>
        </select>
      </div>
      <p>{dataset === "holdout"
        ? "152 synthetic messages kept separate from training and tuning. Real chats may differ."
        : "92 development messages used to tune the chat rules."} All models use Netspeak chat rules.</p>
      <p><Origin id="classifier" /> N-gram and Burn linear · <Origin id="lingua" /> Lingua and fastText</p>
      {pending.length > 0 && <p role="status">Loading {pending.map(r => names[r.id]).join(", ")}…</p>}
      {results.length > 0 && (
        <>
          <Metrics results={results} selected={selected} onSelect={onSelect} />
          <h2>Model details</h2>
          <div className="detail-models">
            {results.map(({ id }) => (
              <button key={id} aria-pressed={selected === id} onClick={() => onSelect(id)}>{names[id]} <Origin id={id} /></button>
            ))}
          </div>
        </>
      )}
      {current && (
        <div className="details" key={selected}>
          <Details {...current} />
          <Initialization id={selected} timings={current.model.timings} />
        </div>
      )}
    </section>
  );
}

function Details({ id, stats }: Result) {
  return (
    <div>
      <h3>{names[id]} · {stats.correct} of {stats.total} correct</h3>
      <details>
        <summary>Inspect {stats.mistakes.length} mistakes</summary>
        <table className="mistakes" aria-label="Misclassified messages">
          <thead><tr><th>Message</th><th>Expected</th><th>Predicted</th></tr></thead>
          <tbody>
            {stats.mistakes.map(({ text, expected, predicted }) => (
              <tr key={text}>
                <th scope="row"><bdi>{text.trim() || "(blank)"}</bdi></th>
                <td>{displayName(expected)}</td><td>{displayName(predicted)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
      <table aria-label="Results by expected label">
        <thead>
          <tr>
            <th>Label</th>
            <th>Correct</th>
            <th title="How often this prediction was right">Precision</th>
            <th title="How often the classifier found this label">Recall</th>
            <th title="Harmonic mean of precision and recall">F1</th>
          </tr>
        </thead>
        <tbody>
          {stats.labels.map(row => (
            <tr key={row.label}>
              <th scope="row">{displayName(row.label)}</th>
              <td>{row.correct}/{row.expected}</td>
              <td>{row.precision.toFixed(3)}</td>
              <td>{row.recall.toFixed(3)}</td>
              <td>{row.f1.toFixed(3)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <dl>
        {stats.lengths.map(group => (
          <div key={group.name}>
            <dt>{group.name} characters</dt>
            <dd>{group.correct}/{group.total} correct</dd>
          </div>
        ))}
      </dl>
      <h3>Single-language messages</h3>
      <dl className="outcomes">
        <div><dt>Wrong supported language</dt><dd>{stats.wrongLanguage}/{stats.singleLanguage}</dd></div>
        <div><dt>Labeled mixed</dt><dd>{stats.singleAsMixed}/{stats.singleLanguage}</dd></div>
        <div><dt>Abstained (unknown or ambiguous)</dt><dd>{stats.abstained}/{stats.singleLanguage}</dd></div>
        <div><dt>Other labels</dt><dd>{stats.other}/{stats.singleLanguage}</dd></div>
      </dl>
      {stats.predictedMixed > 0 && (
        <p>Across all cases, {stats.falseMixed} of {stats.predictedMixed} mixed predictions were incorrect.</p>
      )}
    </div>
  );
}
