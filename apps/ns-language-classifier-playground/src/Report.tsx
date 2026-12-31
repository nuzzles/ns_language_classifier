import type { ReactNode } from "react";
import { names, origin, type ReadyEntry, type Id } from "./detectors";
import type { Dataset } from "./evaluate";
import { ModelDetails } from "./ModelDetails";
import { ChevronRight } from "lucide-react";

export type ReportProps = {
  entries: ReadyEntry[];
  dataset: Dataset;
  setDataset: (value: Dataset) => void;
};

export function ReportHeader({ dataset, setDataset }: Omit<ReportProps, "entries">) {
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 mb-3">
      <span className="origin" data-origin="Netspeak">Netspeak</span>
      <span className="origin" data-origin="External">External</span>
      <select className="max-w-full rounded-lg border bg-card px-2 py-1.5 text-sm sm:ml-auto" aria-label="Message dataset" value={dataset}
        onChange={event => setDataset(event.target.value as Dataset)}>
        <option value="holdout">Held-out · 152 synthetic messages</option>
        <option value="development">Development · 92 tuning messages</option>
      </select>
    </div>
  );
}

export function Chart<Row extends { id: Id }>({ results, title, note, value, format, limit, details, description }: {
  results: Row[];
  title: string;
  note: string;
  value: (row: Row) => number;
  format: (amount: number, row: Row) => ReactNode;
  limit?: number;
  details: (row: Row) => ReactNode;
  description: (row: Row) => string;
}) {
  const max = limit ?? Math.max(...results.map(value));
  return (
    <figure className="panel min-w-0 p-4">
      <figcaption>{title}</figcaption>
      <p className="note mb-2">{note}</p>
      <div className="bars">
        {results.map(row => {
          const amount = value(row);
          return (
            <ModelDetails key={row.id} id={row.id} description={description(row)} trigger={
              <button className="bar-row" data-origin={origin(row.id)}>
                <span>{names[row.id]}</span>
                <span className="track" aria-hidden="true">
                  <span style={{ width: max ? 100 * amount / max + "%" : 0 }} />
                </span>
                <span className="text-right font-mono text-xs">{format(amount, row)}</span>
                <ChevronRight className="size-3.5 text-muted-foreground" />
              </button>
            }>
              {details(row)}
            </ModelDetails>
          );
        })}
      </div>
    </figure>
  );
}
