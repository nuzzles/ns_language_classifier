import { grade } from "./grade";
import { useMemo, type CSSProperties } from "react";
import { groups, names, origin, type Id } from "./detectors";
import { displayName, title } from "./displayName";
import { Target, type TargetProps } from "./Target";
import { count, evaluate, predictions, type Dataset, type Row } from "./evaluate";
import { Chart, ReportHeader, type ReportProps } from "./Report";

import conversations from "../../ns_language_classifier_eval/conversations-counts.json" with { type: "json" };
import audit from "../../ns_language_classifier_eval/dialogue-audit-counts.json" with { type: "json" };
import dialogue from "../../ns_language_classifier_eval/dialogue-counts.json" with { type: "json" };
import commands from "../../ns_language_classifier_eval/commands-counts.json" with { type: "json" };

const snapshots = { conversations, commands, dialogue, audit };
type Snapshot = keyof typeof snapshots;
function hasSnapshot(dataset: EvalDataset): dataset is Snapshot {
  return Object.hasOwn(snapshots, dataset);
}
export type EvalDataset = Dataset | keyof typeof snapshots;
const sources = {
  audit: "Native snapshot · Fresh subtitle sample after tuning. Source language tags can be noisy.",
  dialogue: "Native snapshot · Short subtitle lines in eight languages. Source language tags can be noisy.",
  conversations: "Native snapshot · Public assistant messages, mostly English.",
  commands: "Native snapshot · 1,000 voice commands per supported language.",
  challenge: "Live WASM · Synthetic game chat including slang, mixed languages and shorthand.",
  explicit: "Live WASM · Hand-written profanity, mixed chat and lookalikes. Scores language decisions only.",
  slang: "Live WASM · Hand-written Finglish, gaming slang and lookalikes in other languages.",
  holdout: "Live WASM · Earlier synthetic regression cases.",
  development: "Live WASM · Examples used to develop the chat rules.",
};

function percent(value: number | null) {
  return value === null ? "—" : (100 * value).toFixed(2) + "%";
}

function ratio(correct: number, total: number) {
  return total ? <>{correct}/<wbr />{total}</> : "—";
}

function goal(value: number | null, minimum: number) {
  if (value === null) return {};
  return { color: value >= minimum ? "var(--good)" : "var(--fair)" };
}

type Result = { id: Id; stats: ReturnType<typeof evaluate> };

export function Evaluation({ entries, dataset, setDataset, target, setTarget }: ReportProps<EvalDataset> & TargetProps) {
  const messages = useMemo(() => entries.map(({ id, model }) => ({
    id, rows: hasSnapshot(dataset) ? snapshots[dataset][id] as Row[] : predictions(model, dataset),
  })), [entries, dataset]);
  const results = messages.map(({ id, rows }) => ({ id, stats: evaluate(rows, target) }));
  const { total, decisions } = results[0].stats;
  const required = decisions[2].expected;
  const chart = {
    results,
    description: ({ stats }: Result) => title(target) + " · " + stats.correct + " of " + stats.total + " decisions correct",
    details: (row: Result) => <Details {...row} />,
  };

  return (
    <>
      <ReportHeader snapshots dataset={dataset} setDataset={setDataset}>
        <Target target={target} setTarget={setTarget} />
      </ReportHeader>
      <p className="note mb-3">
        {sources[dataset]} {required} of {total} require review. Perfect routing would give {percent(1 - required / total)} local coverage.
      </p>
      <div className="charts">
        <Chart {...chart} title="Local accuracy" note="Correct allows and blocks · Excludes reviews" budget="Goal ≥ 99%"
          value={({ stats }) => stats.localAccuracy ?? 0} limit={1}
          format={(_, { stats }) => <><span className="hidden sm:inline">{stats.localCorrect}/{stats.local} · </span>
            <span style={goal(stats.localAccuracy, 0.99)}>{percent(stats.localAccuracy)}</span></>} />
        <Chart {...chart} title="Local coverage" note="Share of messages decided without review" budget="Goal ≥ 90%"
          value={({ stats }) => stats.coverage} limit={1}
          format={(v, { stats }) => <><span className="hidden sm:inline">{stats.local}/{stats.total} · </span><span style={goal(v, 0.90)}>{percent(v)}</span></>} />
      </div>
      <section className="panel mt-3 p-4">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h2>Decision accuracy</h2>
          <div className="flex items-center gap-2 font-mono text-xs text-muted-foreground">
            0% <span className="grade-scale" /> 100%
          </div>
        </div>
        <div style={{ "--models": results.length } as CSSProperties}>
          <table className="heatmap" aria-label="Decision accuracy">
            <thead>
              <tr>
                <th scope="col">Source</th>
                {Object.keys(groups).map(group => {
                  const count = results.filter(({ id }) => origin(id) === group).length;
                  return count > 0 && <th key={group} data-origin={group} colSpan={count} style={{ gridColumn: "span " + count }}>{group}</th>;
                })}
              </tr>
              <tr>
                <th>Metric</th>
                {results.map(({ id }) => (
                  <th key={id} scope="col">
                    {names[id]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">Block precision ≥ 99.9%</th>
                {results.map(({ id, stats }) => (
                  <td key={id} style={goal(stats.blockPrecision, 0.999)}>{percent(stats.blockPrecision)}</td>
                ))}
              </tr>
              <tr>
                <th scope="row">Review rate ≤ 10%</th>
                {results.map(({ id, stats }) => (
                  <td key={id} style={goal(stats.coverage, 0.90)}>{percent(stats.reviews / stats.total)}</td>
                ))}
              </tr>
              <tr>
                <th scope="row">Three-way accuracy</th>
                {results.map(({ id, stats }) => (
                  <td key={id} style={grade(stats.correct / stats.total)}>{percent(stats.correct / stats.total)}</td>
                ))}
              </tr>
              <tr>
                <th scope="row" title="Correct allows and blocks divided by messages that should be decided locally">Correct local / eligible</th>
                {results.map(({ id, stats }) => (
                  <td key={id} style={grade(stats.eligibleAccuracy)}>{percent(stats.eligibleAccuracy)}</td>
                ))}
              </tr>
              {results[0].stats.decisions.map(({ action }, i) => (
                <tr key={action}>
                  <th scope="row">{title(action)} · correct / expected</th>
                  {results.map(({ id, stats }) => {
                    const { correct, expected, recall } = stats.decisions[i];
                    return <td key={id} style={grade(recall)}>{ratio(correct, expected)}</td>;
                  })}
                </tr>
              ))}
              <tr>
                <th scope="row">Correct for every target</th>
                {results.map(({ id, stats }) => (
                  <td key={id} style={grade(stats.allTargets / stats.total)}>{ratio(stats.allTargets, stats.total)}</td>
                ))}
              </tr>
              {([
                ["False blocks", "falseBlocks"],
                ["Wrong language allowed", "wrongLanguageAllowed"],
                ["Missed reviews", "skippedReviews"],
                ["Low-confidence reviews", "deferred"],
                ["Unnecessary reviews", "extraReviews"],
              ] as const).map(([label, key]) => (
                <tr key={key}>
                  <th scope="row">{label}</th>
                  {results.map(({ id, stats }) => (
                    <td key={id} style={key === "deferred" ? {} : { color: stats[key] ? "var(--fair)" : "var(--good)" }}>{stats[key]}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="note mt-2">Select a chart row for errors and confidence estimates. Counts can overlap.</p>
      </section>
    </>
  );
}

function Mistakes({ rows }: { rows: Result["stats"]["mistakes"] }) {
  return (
    <table className="mistakes" aria-label="Misclassified messages">
      <thead><tr><th>{rows[0]?.text === undefined ? "Count × length" : "Message"}</th><th>Expected</th><th>Predicted</th></tr></thead>
      <tbody>
        {rows.map(({ text, count, length, expected, predicted, wanted, actual }, i) => (
          <tr key={i}>
            <th scope="row"><bdi>{text === undefined ? count + " × " + ["0–4", "5–12", "13+"][length] + " chars" : text.trim() || "(blank)"}</bdi></th>
            <td><span data-action={wanted}>{title(wanted)}</span><br />{displayName(expected)}</td>
            <td><span data-action={actual}>{title(actual)}</span><br />{displayName(predicted)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Details({ stats }: Result) {
  return (
    <div>
      <dl>
        <div><dt>Correct local decisions</dt><dd>{ratio(stats.localCorrect, stats.local)}</dd></div>
        <div><dt>Correct blocks</dt><dd>{ratio(stats.decisions[1].correct, stats.decisions[1].predicted)}</dd></div>
        <div><dt>Reviews</dt><dd>{stats.reviews} · {stats.deferred} low confidence</dd></div>
      </dl>
      <details>
        <summary>Inspect {count(stats.mistakes)} decision errors</summary>
        <Mistakes rows={stats.mistakes} />
      </details>
      {stats.otherTargetMisses.length > 0 && (
        <details>
          <summary>Correct here, wrong for another target ({count(stats.otherTargetMisses)})</summary>
          <Mistakes rows={stats.otherTargetMisses} />
        </details>
      )}
      <table aria-label="Results by expected action">
        <thead>
          <tr>
            <th>Action</th>
            <th>Correct</th>
            <th title="How often this prediction was right">Precision</th>
            <th title="How often the classifier found this action">Recall</th>
            <th title="Harmonic mean of precision and recall">F1</th>
          </tr>
        </thead>
        <tbody>
          {stats.decisions.map(row => (
            <tr key={row.action}>
              <th scope="row">{title(row.action)}</th>
              <td>{ratio(row.correct, row.expected)}</td>
              <td style={grade(row.precision)}>{percent(row.precision)}</td>
              <td style={grade(row.recall)}>{percent(row.recall)}</td>
              <td style={grade(row.f1)}>{percent(row.f1)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <dl>
        {stats.lengths.map(group => (
          <div key={group.name}>
            <dt>{group.name} characters</dt>
            <dd>{ratio(group.correct, group.total)}</dd>
          </div>
        ))}
      </dl>
      {stats.reliability.length > 0 && <details>
        <summary>Language confidence</summary>
        <p>Estimated and observed language accuracy for scored predictions, including those sent for review.</p>
        <table>
          <thead><tr><th>Confidence</th><th>Count</th><th>Estimate</th><th>Observed</th></tr></thead>
          <tbody>
            {stats.reliability.map(({ min, n, estimated, observed }) => (
              <tr key={min}>
                <th scope="row">{min === 0 ? "<90%" : min === 9900 ? "≥99%" : min === 9500 ? "95–<99%" : "90–<95%"}</th>
                <td>{n}</td><td>{percent(estimated)}</td><td>{percent(observed)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>}
      <h3>Across all learning languages</h3>
      <dl>
        <div><dt>Correct for every target</dt><dd>{stats.allTargets}/{stats.total}</dd></div>
        <div><dt>Exact label and reason</dt><dd>{stats.exact}/{stats.total}</dd></div>
      </dl>
      <p>Each message must lead to the right decision for English, French and Persian learners. A transliteration counts as its language. Reasons can differ when they lead to the same action for everyone.</p>
    </div>
  );
}
