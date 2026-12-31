import type { Classifier } from "ns-language-classifier";
import { useMemo, useState } from "react";
import { displayName } from "./displayName";
import { evaluate, type Dataset } from "./evaluate";

export function Evaluation({ model }: { model: Classifier }) {
  const [dataset, setDataset] = useState<Dataset>("holdout");
  const stats = useMemo(() => evaluate(model, dataset), [model, dataset]);
  return (
    <section id="evaluation" aria-label="Evaluation results">
      <div className="line">
        <select aria-label="Evaluation dataset" value={dataset}
          onChange={event => setDataset(event.target.value as Dataset)}>
          <option value="holdout">Held-out set</option>
          <option value="development">Development set</option>
        </select>
        <strong>{stats.correct}/{stats.total} correct · {(100 * stats.correct / stats.total).toFixed(1)}%</strong>
      </div>
      <p>{dataset === "holdout"
        ? "These synthetic messages were kept separate from training and tuning. Real chats may differ."
        : "These examples helped tune the classifier. Accuracy on new chats may differ."}</p>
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
    </section>
  );
}
