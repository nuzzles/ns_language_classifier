import { loadClassifier } from "@nuzzles/ns-language-classifier-wasm";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./style.css";

const root = createRoot(document.getElementById("root")!);
loadClassifier().then(
  model => root.render(<App model={model} />),
  error => {
    console.error(error);
    root.render(<p role="alert">Couldn’t load the classifier. Refresh to try again.</p>);
  },
);
