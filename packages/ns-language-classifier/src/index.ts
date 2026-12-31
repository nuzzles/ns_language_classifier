import { useEffect, useState } from "react";
import { loadClassifier, type Assets, type Classifier } from "./loader.js";

export * from "./loader.js";

type State =
  | { status: "loading" }
  | { status: "ready"; classifier: Classifier }
  | { status: "error"; error: Error; retry: () => void };

export function useLanguageClassifier({ wasmUrl, weightsUrl }: Assets = {}): State {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<State>({ status: "loading" });

  useEffect(() => {
    // Other components may still be waiting on the same downloads.
    let active = true;
    setState({ status: "loading" });
    loadClassifier({ wasmUrl, weightsUrl }).then(
      classifier => {
        if (active) setState({ status: "ready", classifier });
      },
      error => {
        if (active) setState({ status: "error", error, retry: () => setAttempt(n => n + 1) });
      },
    );
    return () => { active = false; };
  }, [wasmUrl, weightsUrl, attempt]);

  return state;
}
