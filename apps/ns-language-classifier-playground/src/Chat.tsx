import { decide } from "ns-language-classifier/policy";
import { Target, type TargetProps } from "./Target";
import { useMemo, useRef } from "react";
import { Activity, BookOpen, ChevronDown, ChevronRight, Eraser, MessageSquareText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Textarea } from "@/components/ui/textarea";
import { descriptions, groups, names, type ReadyEntry } from "./detectors";
import { Evidence } from "./Evidence";
import { displayName, title } from "./displayName";
import { ModelDetails } from "./ModelDetails";
import { budgets, limitMessage } from "./budgets";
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
  ["damet garm dadash 🔥", "Finglish slang"],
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

export function Chat({ entries, message, setMessage, target, setTarget }: TargetProps & {
  entries: ReadyEntry[];
  message: string;
  setMessage: (message: string) => void;
}) {
  const input = useRef<HTMLTextAreaElement>(null);
  const pickedExample = useRef(false);
  const text = message.trim();
  const predictions = useMemo(() => entries.map(entry => ({
    ...entry, result: predict(entry, text),
  })), [entries, text]);
  const results = predictions.map(row => ({
    ...row, action: row.result && decide(row.result.prediction, target),
  }));
  const unanimous = results.every(row => row.action === results[0].action) && results[0].action;

  return (
    <div className="grid gap-3 md:grid-cols-2 md:gap-4">
      <h1 className="sr-only">Chat playground</h1>
      <section className="panel flex min-w-0 flex-col">
        <div className="panel-heading">
          <label htmlFor="message"><MessageSquareText />Message</label>
          <span className="ml-auto font-mono text-xs text-muted-foreground">{Array.from(message).length}/{budgets.characters}</span>
          <Button variant="ghost" aria-label="Clear message" title="Clear message"
            disabled={!message} onClick={() => {
              setMessage("");
              input.current?.focus();
            }}>
            <Eraser />
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button><BookOpen />Examples<ChevronDown className="size-3.5" /></Button>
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
          id="message" ref={input} dir="auto" rows={2}
          className="field-sizing-fixed min-h-24 flex-1 resize-none rounded-none border-0 p-4 text-xl leading-relaxed shadow-none focus-visible:ring-0 md:text-2xl dark:bg-transparent"
          placeholder="Type a message…" spellCheck={false} autoComplete="off"
          autoCorrect="off" autoCapitalize="off" value={message}
          onChange={event => setMessage(limitMessage(event.target.value))}
        />
        <div className="flex flex-wrap items-center justify-between gap-2 border-t px-4 py-2.5">
          <Target target={target} setTarget={setTarget} />
          {unanimous && <span className="text-sm" data-action={unanimous} role="status">
            {unanimous === "block" ? "Please write in " + title(target) + "." :
              unanimous === "review" ? "Send for review" : "Ready to send"}
          </span>}
        </div>
      </section>
      <section className="panel predictions" aria-labelledby="live">
        <div className="panel-heading">
          <h2 id="live"><Activity />Live predictions</h2>
          {unanimous && <span className="text-xs font-medium text-emerald-300">Same decision</span>}
        </div>
        <div aria-live="polite">
          {Object.entries(groups).map(([group, ids]) => (
            <div key={group} data-origin={group}>
              <h3 className="origin">{group}</h3>
              {results.filter(row => ids.some(id => id === row.id)).map(({ id, result, model, action }) => (
                <ModelDetails key={id} id={id} description={descriptions[id]} trigger={
                  <button className="prediction group" disabled={!result}>
                    <span>{names[id]}
                      {result?.prediction.calibration && <span className="ml-2 inline-block font-mono text-xs text-muted-foreground"
                        title="Estimated language accuracy on similar messages">
                        {(result.prediction.calibration.confidence / 100).toFixed(2)}%
                      </span>}
                    </span>
                    {result ? <span className="label" data-label={result.prediction.label.value}>{displayName(result.prediction.label)}</span>
                      : <span className="text-muted-foreground">—</span>}
                    {action && <span className="decision" data-action={action}>
                      {title(action)}
                    </span>}
                    <ChevronRight className="size-4 text-muted-foreground group-disabled:invisible" />
                  </button>
                }>
                  {result && (
                    <Evidence target={target} model={model} text={text} prediction={result.prediction} time={ms(result.duration)} />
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
