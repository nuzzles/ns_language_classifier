import type { ReactNode } from "react";
import { names, origin, type ReadyEntry, type Id } from "./detectors";
import type { Dataset } from "./evaluate";
import { ModelDetails } from "./ModelDetails";
import { ChevronRight } from "lucide-react";

export type ReportProps<D extends string = Dataset> = {
  entries: ReadyEntry[];
  dataset: D;
  setDataset: (value: D) => void;
};

export function ReportHeader<D extends string>({ dataset, setDataset, children, snapshots }: Omit<ReportProps<D>, "entries"> & {
  children?: ReactNode;
  snapshots?: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 mb-3">
      <span className="origin" data-origin="Netspeak">Netspeak</span>
      <span className="origin" data-origin="External">External</span>
      <div className="flex min-w-0 flex-wrap gap-3 sm:ml-auto">
        {children}
        <label className="flex min-w-0 items-center gap-2 text-sm">
          <span className="shrink-0 text-muted-foreground">Data set</span>
          <select className="min-w-0 rounded-lg border bg-card px-2 py-1.5" value={dataset}
            onChange={event => setDataset(event.target.value as D)}>
            <option value="challenge">Chat challenge · 116</option>
            <option value="slang">Finglish &amp; slang · 92</option>
            <option value="explicit">Explicit slang · 80</option>
            {snapshots && <option value="dialogue">Short dialogue · 5,000</option>}
            {snapshots && <option value="audit">Dialogue audit · 5,000</option>}
            {snapshots && <option value="conversations">OpenAssistant · 10,000</option>}
            {snapshots && <option value="commands">MASSIVE · 3,000</option>}
            <option value="holdout">Regression · 152</option>
            <option value="development">Development · 92</option>
          </select>
        </label>
      </div>
    </div>
  );
}

export function Chart<Row extends { id: Id }>({ results, title, budget, note, value, format, limit, details, description }: {
  results: Row[];
  title: string;
  budget?: string;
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
      <figcaption className="flex flex-wrap items-center justify-between gap-1">
        {title}
        {budget && <span className="rounded-md bg-muted px-2 py-1 font-mono text-xs font-normal text-foreground">
          {budget}
        </span>}
      </figcaption>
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
