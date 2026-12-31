import { useMemo, useState } from "react";
import { names, type ViewProps, type Detector, type Id } from "./detectors";
import { displayName } from "./displayName";
import { evaluate, warmAverage, type Dataset } from "./evaluate";
import { ModelRow } from "./ModelRow";

function score(stats: ReturnType<typeof evaluate>) {
  return `${stats.correct}/${stats.total} · ${(100 * stats.correct / stats.total).toFixed(1)}%`;
}

function Summary({ model, dataset, id, selected, onSelect }: Omit<ViewProps, "entries"> & {
  id: Id; model: Detector; dataset: Dataset;
}) {
  const result = useMemo(() => {
    const stats = evaluate(model, dataset, true);
    return { stats, time: warmAverage(model, dataset) };
  }, [model, dataset]);
  return (
    <ModelRow id={id} selected={selected} onSelect={onSelect}>
      <td>{score(result.stats)}</td>
      <td>{result.time.toFixed(1)} µs</td>
    </ModelRow>
  );
}

export function Evaluation({ entries, selected, onSelect }: ViewProps) {
  const [dataset, setDataset] = useState<Dataset>("holdout");
  const current = entries.find(entry => entry.id === selected)?.model;
  return (
    <section id="evaluation" aria-label="Evaluation results">
      <div className="line">
        <h2>Single-language comparison</h2>
        <select aria-label="Evaluation dataset" value={dataset}
          onChange={event => setDataset(event.target.value as Dataset)}>
          <option value="holdout">Held-out set</option>
          <option value="development">Development set</option>
        </select>
      </div>
      <p>{dataset === "holdout"
        ? "These synthetic messages were kept separate from training and tuning. Real chats may differ."
        : "These examples helped tune the classifier. Accuracy on new chats may differ."}</p>
      <table className="comparison" aria-label="Single-language scores">
        <thead><tr><th>Model</th><th>Correct</th><th>Warm mean</th></tr></thead>
        <tbody>
          {entries.map(({ id, model }) => model && (
            <Summary key={id} id={id} model={model} dataset={dataset} selected={selected} onSelect={onSelect} />
          ))}
        </tbody>
      </table>
      <p>Every model sees the same English, French and Persian messages. Abstentions count as misses.
        Times average ten warm passes in this browser.</p>
      {current && <Details key={selected} id={selected} model={current} dataset={dataset} />}
    </section>
  );
}

function Details({ id, model, dataset }: { id: Id; model: Detector; dataset: Dataset }) {
  const [full, setFull] = useState(true);
  const includeChat = Boolean(model.chat) && full;
  const stats = useMemo(() => evaluate(model, dataset, !includeChat), [model, dataset, includeChat]);
  return (
    <>
      <div className="line detail-heading">
        <h2>{names[id]} · {includeChat ? "All chat labels" : "Single language"}</h2>
        <strong>{score(stats)} correct</strong>
      </div>
      {model.chat && (
        <label className="scope">
          <input type="checkbox" checked={full} onChange={event => setFull(event.target.checked)} />
          Include the seven extra chat labels (N-gram only)
        </label>
      )}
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
      <h2>Single-language messages</h2>
      <dl className="outcomes">
        <div><dt>Wrong supported language</dt><dd>{stats.wrongLanguage}/{stats.singleLanguage}</dd></div>
        <div><dt>Labeled mixed</dt><dd>{stats.singleAsMixed}/{stats.singleLanguage}</dd></div>
        <div><dt>Abstained (unknown or ambiguous)</dt><dd>{stats.abstained}/{stats.singleLanguage}</dd></div>
        <div><dt>Other labels</dt><dd>{stats.other}/{stats.singleLanguage}</dd></div>
      </dl>
      {stats.predictedMixed > 0 && (
        <p>Across all cases, {stats.falseMixed} of {stats.predictedMixed} mixed predictions were incorrect.</p>
      )}
    </>
  );
}
