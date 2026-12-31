import type { Language } from "ns-language-classifier/policy";
import { lazy, Suspense, useEffect, useState } from "react";
import { ChartNoAxesColumn, ListChecks, SquareTerminal } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Github } from "./components/Github";
import { Loading } from "./Loading";
import { Chat, defaultMessage } from "./Chat";
import { Comparison } from "./Comparison";
import type { EvalDataset } from "./Evaluation";
import { useDetectors, type ReadyEntry } from "./detectors";
import type { Dataset } from "./evaluate";

const Evaluation = lazy(() => import("./Evaluation").then(module => ({ default: module.Evaluation })));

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
  const [target, setTarget] = useState<Language>("french");
  const [dataset, setDataset] = useState<Dataset>("challenge");
  const [evalDataset, setEvalDataset] = useState<EvalDataset>("challenge");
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

  if (!entries.every((entry): entry is ReadyEntry => Boolean(entry.model))) {
    return <Loading entries={entries} retry={retry} />;
  }

  const report = { entries, dataset, setDataset };
  return (
    <Tabs value={active} onValueChange={navigate} className="gap-0">
      <header className="border-b bg-card/60">
        <div className="shell navbar">
          <div className="flex items-center gap-2 whitespace-nowrap">
            <span className="font-semibold tracking-tight">Netspeak</span>
            <span className="rounded-md border border-primary/20 bg-primary/10 px-2 py-1 text-xs font-medium text-primary">
              Toy classifier
            </span>
          </div>
          <TabsList aria-label="Classifier views" variant="line">
            <TabsTrigger value="playground"><SquareTerminal />Playground</TabsTrigger>
            <TabsTrigger value="comparison"><ChartNoAxesColumn />Comparison</TabsTrigger>
            <TabsTrigger value="evaluation"><ListChecks />Eval</TabsTrigger>
          </TabsList>
          <a className="source" aria-label="GitHub repository" title="GitHub repository"
            href="https://github.com/nuzzles/ns_language_classifier">
            <Github className="size-5" />
          </a>
        </div>
      </header>

      <div className="shell py-3 sm:py-5">
        <TabsContent value="playground">
          <Chat target={target} setTarget={setTarget} entries={entries} message={message} setMessage={setMessage} />
        </TabsContent>
        <TabsContent value="comparison">
          <Comparison {...report} />
        </TabsContent>
        <TabsContent value="evaluation">
          <Suspense fallback={<p role="status">Loading evaluation…</p>}>
            <Evaluation entries={entries} dataset={evalDataset} setDataset={setEvalDataset} target={target} setTarget={setTarget} />
          </Suspense>
        </TabsContent>
      </div>
    </Tabs>
  );
}
