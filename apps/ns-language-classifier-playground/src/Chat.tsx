import { useMemo, useRef } from "react";
import { Activity, BookOpen, ChevronDown, ChevronRight, Eraser, MessageSquareText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Textarea } from "@/components/ui/textarea";
import { descriptions, groups, names, type ReadyEntry } from "./detectors";
import { Evidence } from "./Evidence";
import { displayName } from "./displayName";
import { ModelDetails } from "./ModelDetails";
import { ms } from "./time";

const examples = [
  ["Hey, are you free?", "English"],
  ["Bonjour, comment ça va ?", "French"],
  ["سلام خوبی؟", "Persian"],
  ["Je suis very tired", "Mixed"],
  ["ok", "Ambiguous"],
  ["gg wp", "Shorthand"],
  ["😂", "Non-linguistic"],
  ["salam khoobi", "Transliteration"],
  ["Hola amigo", "Unsupported"],
  ["zqxwvv", "Unknown"],
];

function predict(entry: ReadyEntry, text: string) {
  if (!text) return;
  const start = performance.now();
  const prediction = entry.model.predict(text);
  return { prediction, duration: performance.now() - start };
}

export const defaultMessage = examples[3][0];

export function Chat({ entries, message, setMessage }: {
  entries: ReadyEntry[];
  message: string;
  setMessage: (message: string) => void;
}) {
  const input = useRef<HTMLTextAreaElement>(null);
  const pickedExample = useRef(false);
  const text = message.trim();
  const results = useMemo(() => entries.map(entry => ({
    ...entry, result: predict(entry, text),
  })), [entries, text]);
  const labels = results.flatMap(row => row.result ? [row.result.prediction.label] : []);
  const unanimous = labels.length === entries.length && new Set(labels).size === 1;

  return (
    <div className="grid gap-3 md:grid-cols-2 md:gap-4">
      <h1 className="sr-only">Chat playground</h1>
      <section className="panel flex min-w-0 flex-col">
        <div className="panel-heading">
          <label htmlFor="message"><MessageSquareText />Message</label>
          <span className="ml-auto font-mono text-xs text-muted-foreground">{message.length}/1000</span>
          <Button variant="ghost" size="icon-sm" aria-label="Clear message" title="Clear message"
            disabled={!message} onClick={() => {
              setMessage("");
              input.current?.focus();
            }}>
            <Eraser />
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="sm"><BookOpen />Examples<ChevronDown className="size-3.5" /></Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" collisionPadding={12} className="w-80 max-w-[90vw] rounded-xl p-1.5"
              onCloseAutoFocus={event => {
                if (!pickedExample.current) return;
                pickedExample.current = false;
                event.preventDefault();
                input.current?.focus({ preventScroll: true });
              }}>
              {examples.map(([example, category]) => (
                <DropdownMenuItem key={example} onSelect={() => {
                  pickedExample.current = true;
                  setMessage(example);
                }}
                  className="cursor-pointer justify-between rounded-lg py-2">
                  <bdi>{example}</bdi><span className="text-xs text-muted-foreground">{category}</span>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        <Textarea
          id="message" ref={input} dir="auto" rows={2} maxLength={1000}
          className="field-sizing-fixed min-h-24 flex-1 resize-none rounded-none border-0 p-4 text-xl leading-relaxed shadow-none focus-visible:ring-0 md:text-2xl dark:bg-transparent"
          placeholder="Type a message…" spellCheck={false} autoComplete="off"
          autoCorrect="off" autoCapitalize="off" value={message}
          onChange={event => setMessage(event.target.value)}
        />
      </section>
      <section className="panel predictions" aria-labelledby="live">
        <div className="panel-heading">
          <h2 id="live"><Activity />Live predictions</h2>
          {unanimous && <span className="text-xs font-medium text-emerald-300">All agree</span>}
        </div>
        <div aria-live="polite">
          {Object.entries(groups).map(([group, ids]) => (
            <div key={group} data-origin={group}>
              <h3 className="origin">{group}</h3>
              {results.filter(row => ids.some(id => id === row.id)).map(({ id, result, model }) => (
                <ModelDetails key={id} id={id} description={descriptions[id]} trigger={
                  <button className="prediction group" disabled={!result}>
                    <span>{names[id]}</span>
                    {result ? <span className="label" data-label={result.prediction.label}>{displayName(result.prediction.label)}</span>
                      : <span className="text-muted-foreground">—</span>}
                    <ChevronRight className="size-4 text-muted-foreground group-disabled:invisible" />
                  </button>
                }>
                  {result && (
                    <Evidence model={model} text={text} prediction={result.prediction} time={ms(result.duration)} />
                  )}
                </ModelDetails>
              ))}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
