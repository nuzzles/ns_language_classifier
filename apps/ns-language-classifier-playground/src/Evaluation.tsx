import { useMemo, type CSSProperties } from "react";
import { groups, names, origin, type Id } from "./detectors";
import { displayName } from "./displayName";
import { evaluate } from "./evaluate";
import { Chart, ReportHeader, type ReportProps } from "./Report";

type Result = { id: Id; stats: ReturnType<typeof evaluate> };

// Use the same absolute scale for both datasets and all per-label metrics.
function grade(score: number) {
  const low = score < 0.5 ? "var(--poor)" : "var(--fair)";
  const high = score < 0.5 ? "var(--fair)" : "var(--good)";
  const weight = score < 0.5 ? score * 2 : (score - 0.5) * 2;
  return { color: `color-mix(in oklab, ${low}, ${high} ${weight * 100}%)` };
}

export function Evaluation({ entries, dataset, setDataset }: ReportProps) {
  const results = useMemo(() => entries.map(({ id, model }) => ({
    id, stats: evaluate(model, dataset),
  })), [entries, dataset]);
  const labels = results[0].stats.labels;
  const chart = {
    results,
    description: ({ stats }: Result) => stats.correct + " of " + stats.total + " correct",
    details: (row: Result) => <Details {...row} />,
  };

  return (
    <>
      <ReportHeader dataset={dataset} setDataset={setDataset} />
      <div className="charts">
        <Chart {...chart} title="Correct chat labels" note="Accuracy across all 10 labels"
          value={({ stats }) => stats.correct / stats.total} limit={1}
          format={(v, { stats }) => <>{stats.correct}/{stats.total} · <span style={grade(v)}>{(100 * v).toFixed(1)}%</span></>} />
        <Chart {...chart} title="Wrong language hints" note="Incorrect hints out of all language hints"
          value={({ stats }) => stats.wrongHints}
          format={(v, { stats }) => v + " of " + stats.offered} />
      </div>
      <section className="panel mt-3 p-4">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h2>Correct by label</h2>
          <div className="flex items-center gap-2 font-mono text-xs text-muted-foreground">
            0% <span className="grade-scale" /> 100%
          </div>
        </div>
        <div style={{ "--models": results.length } as CSSProperties}>
          <table className="heatmap" aria-label="Correct by label">
            <thead>
              <tr>
                <th scope="col">Source</th>
                {Object.keys(groups).map(group => {
                  const count = results.filter(({ id }) => origin(id) === group).length;
                  return count > 0 && <th key={group} data-origin={group} colSpan={count} style={{ gridColumn: "span " + count }}>{group}</th>;
                })}
              </tr>
              <tr>
                <th>Expected</th>
                {results.map(({ id }) => (
                  <th key={id} scope="col">
                    {names[id]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {labels.map(({ label }, i) => (
                <tr key={label}>
                  <th scope="row">{displayName(label)}</th>
                  {results.map(({ id, stats }) => {
                    const { correct, expected, recall } = stats.labels[i];
                    return (
                      <td key={id} style={grade(recall)}>
                        {correct}/{expected}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

function Details({ stats }: Result) {
  return (
    <div>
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
              <td style={grade(row.precision)}>{row.precision.toFixed(3)}</td>
              <td style={grade(row.recall)}>{row.recall.toFixed(3)}</td>
              <td style={grade(row.f1)}>{row.f1.toFixed(3)}</td>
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
