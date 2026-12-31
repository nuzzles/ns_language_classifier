import { useEffect, useState } from "react";
import { ArrowUpRight, ChartNoAxesColumn, ListChecks, SquareTerminal } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Chat, defaultMessage } from "./Chat";
import { Comparison } from "./Comparison";
import { Evaluation } from "./Evaluation";
import { useDetectors } from "./detectors";
import type { Dataset } from "./evaluate";

function currentView() {
  const params = new URLSearchParams(location.search);
  if (params.has("evaluation")) return "evaluation";
  if (params.has("comparison")) return "comparison";
  return "playground";
}

export function Playground() {
  const { entries, retry } = useDetectors();
  const [active, setActive] = useState<string>(currentView);
  const [message, setMessage] = useState(defaultMessage);
  const [dataset, setDataset] = useState<Dataset>("holdout");
  const ready = entries.filter(entry => entry.model).length;
  const pending = entries.some(entry => !entry.model && !entry.error);

  useEffect(() => {
    const restore = () => setActive(currentView());
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, []);

  function navigate(view: string) {
    const url = new URL(location.href);
    url.search = view === "playground" ? "" : "?" + view;
    history.pushState(null, "", url);
    setActive(view);
  }

  const report = { entries, dataset, setDataset };
  return (
    <Tabs value={active} onValueChange={navigate} className="gap-0">
      <header className="border-b bg-card/60">
        <div className="shell navbar">
          <div className="flex items-center gap-2 font-semibold tracking-tight">
            Netspeak <span className="text-zinc-600 font-normal">/</span>
            <span className="text-muted-foreground text-sm font-medium">Chat classifier</span>
          </div>
          <TabsList aria-label="Classifier views" variant="line">
            <TabsTrigger value="playground"><SquareTerminal />Playground</TabsTrigger>
            <TabsTrigger value="comparison"><ChartNoAxesColumn />Comparison</TabsTrigger>
            <TabsTrigger value="evaluation"><ListChecks />Eval</TabsTrigger>
          </TabsList>
          <div className="flex items-center gap-4 justify-self-end text-[13px] text-muted-foreground">
            <span role="status" className="inline-flex items-center gap-2">
              <span className={ready === entries.length ? "dot bg-emerald-400" : "dot bg-amber-400"} />
              {ready}/{entries.length} ready
            </span>
            <a className="source" href="https://github.com/nuzzles/ns_language_classifier">
              GitHub <ArrowUpRight className="size-3.5" />
            </a>
          </div>
        </div>
      </header>
      <div className="shell pb-10">
        {entries.some(entry => entry.error) && (
          <p role="alert" className="mt-5 text-amber-300">Some models failed to load. <button className="underline" onClick={retry}>Retry</button></p>
        )}
        <TabsContent value="playground">
          <Chat entries={entries} message={message} setMessage={setMessage} />
        </TabsContent>
        {active !== "playground" && pending && <p className="pt-10" role="status">Loading models…</p>}
        <TabsContent value="comparison">
          {!pending && ready > 0 && <Comparison {...report} />}
        </TabsContent>
        <TabsContent value="evaluation">
          {!pending && ready > 0 && <Evaluation {...report} />}
        </TabsContent>
      </div>
    </Tabs>
  );
}
