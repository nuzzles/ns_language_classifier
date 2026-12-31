import { CircleAlert, LoaderCircle, RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { names, type Entry } from "./detectors";

export function Loading({ entries, retry }: { entries: Entry[]; retry: () => void }) {
  const ready = entries.filter(entry => entry.model).length;
  const failed = entries.filter(entry => entry.error);
  const pending = entries.filter(entry => !entry.model && !entry.error);
  const loading = pending.length > 0;

  return (
    <div className="grid min-h-dvh place-items-center p-5">
      <section className="panel w-full max-w-sm p-6">
        <div className="flex items-center gap-2.5">
          {loading ? <LoaderCircle className="size-5 text-primary motion-safe:animate-spin" />
            : <CircleAlert className="size-5 text-amber-300" />}
          <h1 className="font-semibold">{loading ? "Loading models" : "Download failed"}</h1>
          <span className="ml-auto font-mono text-xs text-muted-foreground">{ready}/{entries.length}</span>
        </div>
        <div className="my-4 flex gap-1.5" role="progressbar" aria-label="Models ready"
          aria-valuemin={0} aria-valuenow={ready} aria-valuemax={entries.length}>
          {entries.map((entry, index) => (
            <span key={entry.id} className={"h-1.5 flex-1 rounded-full transition-colors " +
              (index < ready ? "bg-primary" : "bg-muted")} />
          ))}
        </div>
        {loading ? (
          <p role="status" className="note">{pending.map(entry => names[entry.id]).join(", ")}</p>
        ) : (
          <div className="flex items-center justify-between gap-2">
            <p role="alert" className="note">{failed.map(entry => names[entry.id]).join(", ")}</p>
            <Button size="sm" onClick={retry}><RotateCw />Retry</Button>
          </div>
        )}
      </section>
    </div>
  );
}
