import type { Classifier } from "ns-language-classifier";
import { useMemo } from "react";
import { displayName } from "./displayName";
import { evaluate } from "./evaluate";

export function Evaluation({ model }: { model: Classifier }) {
  const stats = useMemo(() => evaluate(model), [model]);
  return (
    <section id="evaluation" aria-labelledby="evaluation-title">
      <div className="line">
        <h2 id="evaluation-title">Development set</h2>
        <strong>{stats.correct}/{stats.total} correct · {(100 * stats.correct / stats.total).toFixed(1)}%</strong>
      </div>
      <p>These examples helped tune the classifier. Accuracy on new chats may differ.</p>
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
      <p>Wrong language on {stats.wrongLanguage}/{stats.singleLanguage} single-language messages.</p>
    </section>
  );
}
