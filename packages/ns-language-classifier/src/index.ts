import { useEffect, useState } from "react";
import { loadClassifier, type Assets } from "./loader.js";

export * from "./loader.js";

type Paths = Omit<Assets, "signal">;
export type ClassifierState<T> =
  | { status: "loading" }
  | { status: "ready"; classifier: T }
  | { status: "error"; error: Error; retry: () => void };

export function useLanguageClassifier(assets?: Paths) {
  return useClassifier(loadClassifier, assets);
}

/** Pass a package's stable loadClassifier function. Each mount owns its subscription. */
export function useClassifier<T>(
  load: (assets: Assets) => Promise<T>,
  { wasmUrl, weightsUrl }: Paths = {},
): ClassifierState<T> {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<ClassifierState<T>>({ status: "loading" });

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setState({ status: "loading" });
    load({ wasmUrl, weightsUrl, signal }).then(
      classifier => {
        if (!signal.aborted) setState({ status: "ready", classifier });
      },
      error => {
        if (!signal.aborted) setState({ status: "error", error, retry: () => setAttempt(n => n + 1) });
      },
    );
    return () => controller.abort();
  }, [load, wasmUrl, weightsUrl, attempt]);

  return state;
}
