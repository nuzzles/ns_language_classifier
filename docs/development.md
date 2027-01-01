# Development

## Running locally

Use stable Rust, Node.js 22.22+ and pnpm. The first build needs curl, shasum
and network access for the pinned fastText model.

```sh
rustup target add wasm32-unknown-unknown
cargo install --locked wasm-pack --version 0.14.0
pnpm install --frozen-lockfile
pnpm dev:playground
```

Open [the playground](http://127.0.0.1:8137/). Vite reloads React edits.
Restart after changing Rust, packages or training data.

| Command | Purpose |
| --- | --- |
| `pnpm build:wasm --release` | Build the Burn linear package and weights |
| `pnpm build:wasm --release --all` | Build [all three packages](comparison.md#browser-packages) |
| `pnpm check` | Package frozen weights, build all packages, type-check and run browser package tests |
| `./scripts/check-packages.sh` | Test the built npm tarballs outside the workspace |
| `pnpm build:playground` | Build the production site, including assets and credits |

The [packaging script](../scripts/package-ns-language-classifier.sh) builds
each package in a temporary directory. It checks generated bindings and
TypeScript before replacing files in `dist`. Rust supplies the label and
prediction types through tsify and wasm-bindgen. The build reads the vote
order from Rust once so the language picker can render before downloads finish.

## Using the packages

Run `pnpm pack:wasm` and `pnpm pack:weights`. Install the resulting
`ns-language-classifier` tarball in your app and the matching
`ns-language-classifier-weights` tarball as a dev dependency. Copy the
model and attribution before serving the app.

```sh
pnpm exec copy-ns-language-classifier-weights --output public
```

```tsx
import { decide, useLanguageClassifier } from "ns-language-classifier";

function LanguageHint({ text }: { text: string }) {
  const state = useLanguageClassifier();
  if (state.status === "loading") return null;
  if (state.status === "error") return <button onClick={state.retry}>Retry</button>;
  const action = decide(state.classifier.predict(text), "french");
  return <span>{action === "block" ? "Please write in French." : action}</span>;
}
```

Outside React, import `loadClassifier` from `ns-language-classifier/loader`.
The loader fetches WASM and weights in parallel. Pass trusted `wasmUrl`
and `weightsUrl` values to change hosting paths. Serve WASM as
`application/wasm` for streaming compilation. Fetch verifies the weights
against the SHA-256 digest packaged with the loader.

Each model has one immutable instance per loaded module. Concurrent callers
share work. A caller can pass an AbortSignal as `signal` to unsubscribe.
The last cancellation stops outstanding downloads. A retry reloads failed
assets and can reuse initialized WASM. To switch models use a fresh page or
worker. Both fastText rankings share one model.

### Using a WASM handle directly

If you own the downloads, import the constructor from the package's `/wasm`
entry point. Use trusted, verified bytes. The direct constructor and cached
loader share a module, so choose one owner. Construct once and reuse the handle.

```ts
import init, { NetspeakClassifierLinear } from "ns-language-classifier/wasm";

await init();
const model = new NetspeakClassifierLinear(weights);
const prediction = model.predict("Bonjour");
const votes = model.languages.map((language, i) => [language, prediction.votes[i]]);
const trigrams = model.trigrams("Bonjour", 4);
```

Call `model.free()` at shutdown. This releases the handle. The module
keeps its weights until the instance is discarded.

## Training

```sh
pnpm train
cargo run --locked --release -- --target fr "Bonjour, comment ça va ?"
```

The [training data guide](../training-data/README.md) covers sources and
regeneration. Burn trains two tables. The first learns how whole words and
two- to four-character fragments vote for each language. The second learns
from entire messages, including adjacent word pairs. It can corroborate
a weak word vote. The [decision rules](comparison.md#how-chat-labels-work)
still check for conflicting evidence.

Both tables use AdaGrad over 20 passes on CPU. Training rounds the learned
weights to signed bytes. The CLI and evaluator embed
`crates/ns_language_classifier_linear/linear.bin`. The browser fetches the
same file separately and sums the weights without a Burn runtime.
`model.trigrams()` shows the signed contribution of each interior trigram
to a word's language scores. A negative weight lowers that score.

To evaluate a candidate without replacing the default model, pass
`--output target/candidate.bin` to the trainer and `--weights target/candidate.bin`
to the evaluator. The evaluator still uses the packaged confidence tables
until you refit them.

The CLI reads one message per line from stdin when invoked without a message.
Use `--target en`, `fr` or `fa` to include the send decision in each JSON result.

## Evaluation data

[Eval](https://nuzzles.github.io/ns_language_classifier/?evaluation) runs the
five synthetic sets live. The larger sets use native counts. See the
[dataset limitations](comparison.md#evaluation-sources) before interpreting results.

```sh
python3 -B -m unittest discover -s scripts
./scripts/fit-confidence.sh
./scripts/benchmark-confidence.sh
```

After updating the training data, run `pnpm train` first. The fitting script
verifies sources, builds disjoint splits and fits confidence on
calibration and validation counts. Freeze weights and thresholds before the
benchmark script regenerates all four snapshots. Rebuild the packages afterward.

Keep source archives in `target/chat-sources/` and extracted text in
`target/evaluation/`. Only aggregate counts and synthetic examples belong in
the app. For custom JSON use the [label keys](../apps/ns_language_classifier_eval/labels.json)
and an array of messages per key. Add `--counts target/counts.json` to the
evaluator to export aggregates without logging message text.
