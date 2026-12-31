# Development

Run the classifier or evaluate it against the bundled examples.

```sh
cargo run --locked --release -- "Bonjour, comment ça va ?"
cargo run --locked --release -p ns_language_classifier_eval
```

With no arguments, the CLI reads one message per line from standard input.
Use `cargo run -- --help` for options.

### Training

The CLI, evaluator and browser use the same checked-in weights. After editing
the word lists in `training-data/`, regenerate the weights with the trainer.

```sh
cargo run --locked -p ns_language_classifier_ngram_train
```

The trainer counts sequences of two to four characters in each language.
For example, if `bon` occurs twice as often in French as in English and never
in Persian, French gets two thirds of that trigram's score.

The trainer saves the vocabulary and counts in
`crates/ns_language_classifier_n_gram/ngram.bin`. Commit it with the word lists.
The CLI and evaluator embed it with `include_bytes!`. The browser downloads it
separately. Both use `rkyv` to validate the tables once and search them in memory.

### Browser playground

The [playground](https://nuzzles.github.io/ns_language_classifier/) runs all five
modes on each message in the browser. Choose a message from Examples or type
your own. Open a prediction to see its word votes. N-gram also shows trigram
counts. Netspeak models include N-gram and Burn linear. External models include
Lingua and the two fastText modes, which share one download. Lingua embeds its
data in roughly 16 MB of uncompressed WASM.

[Comparison](https://nuzzles.github.io/ns_language_classifier/?comparison)
shows speed, startup and file sizes. Open a chart row for the timeline and
download details. Warm times average ten passes over the selected dataset.
Startup measures wall time from each package's first request and excludes
its JavaScript import. Models load concurrently and can compete for bandwidth.
Cached files can load faster.

[Eval](https://nuzzles.github.io/ns_language_classifier/?evaluation) compares
all ten chat labels and wrong language hints. Open a row for mistakes,
precision, recall and F1.

### Evaluation data

`cases.json` contains 92 examples used to tune the rules. The independent
`holdout.json` contains 152 new synthetic messages written before comparing
models. It includes 32 messages per language and eight for each of seven other
labels. The three languages cover similar situations, including typos, brief
replies and dropped connections. These examples measure behavior on a small
balanced set. They do not estimate the distribution of real Netspeak traffic.

Run `cargo run --locked --release -p ns_language_classifier_eval -- --holdout`.
Keep the set fixed and out of training, thresholds and model selection. Words
can recur across sets. Tests check for duplicate messages and overlap with
development examples. If you tune against these results, collect a fresh set
before reporting independent accuracy.

### Running locally

With Node.js 22.22+ and pnpm installed, run these commands from the repository root.

```sh
rustup target add wasm32-unknown-unknown
cargo install --locked wasm-pack
pnpm install --frozen-lockfile
pnpm dev:playground
```

Open [the playground](http://127.0.0.1:8137/). Vite reloads React edits automatically.
The dev script builds the [detector packages](comparison.md#browser-packages)
and copies weights and attribution to the public directory. The first build
requires curl, shasum and network access to download the fastText model. Restart it after changing Rust, the npm
packages or training data.

- `pnpm check` checks TypeScript and compares WASM predictions with the Rust CLI.
- `pnpm build:playground` builds the production site.
- `pnpm pack:wasm` packs the React hook, loader and release WASM.
- `pnpm pack:weights` packs the trained weights and copy command.

### Using the packages

Install the two local tarballs from the repository root in your app. Use
`ns-language-classifier` at runtime and `ns-language-classifier-weights`
as a dev dependency. Run this command before serving or building your app.

```sh
pnpm exec copy-ns-language-classifier-weights --output public
```

This writes `public/ns-language-classifier/ngram.bin`. A Node build script
can also import `copyLanguageClassifierWeights` from
`ns-language-classifier-weights` and call it with `{ outputDirectory: "public" }`.

```tsx
import { useLanguageClassifier } from "ns-language-classifier";

function LanguageHint({ text }: { text: string }) {
  const state = useLanguageClassifier();
  if (state.status === "loading") return null;
  if (state.status === "error") return <button onClick={state.retry}>Retry</button>;
  return <span>{state.classifier.predict(text).label}</span>;
}
```

Outside React, import `loadClassifier` from `ns-language-classifier/loader`.
Both APIs fetch the bundled WASM and `/ns-language-classifier/ngram.bin`
in parallel. Pass `weightsUrl` for a CDN or a different public path. Use
cache revalidation or version the URL when the weights change. You can also
pass `wasmUrl`. Use one WASM URL per page and serve it as `application/wasm`
for streaming compilation.

`classifier.timings.totalMs` measures wall time from starting the loader until
the model is ready. The timeline aligns both requests with WASM compilation,
instantiation and weight validation. These steps can overlap.

Download time runs from the first response byte to the last. Initializing
the weights copies them into WASM memory and validates the archive.
The file sizes table compares the response body before decompression with
the uncompressed file and a Brotli quality 11 measurement made at build time.
See the [compression experiments](compression.md) for reproducible size measurements.
The server controls HTTP compression. For cross-origin assets, set
`Timing-Allow-Origin` to let the browser expose network timings.

### Experimental linear n-gram classifier

Train on the CPU and compare the resulting weights with the shipped model.

```sh
cargo run --release --locked -p ns_language_classifier_linear_train
cargo run --release --locked -p ns_language_classifier_eval -- --holdout --linear target/linear.bin
```

Both models read the same vocabulary. The linear trainer starts with zero
scores for each language. For each word it adds the scores of its character
fragments. When a French word like `bonjour` gets a low French score, training
increases that score for fragments like `bon`. Other examples can pull the same
weight in the opposite direction. Burn computes these adjustments from the
cross-entropy loss. AdaGrad updates the weights over 20 passes.

Hashing puts fragments into 8,192 rows. Collisions share coefficients. Each
row holds three little-endian f32 scores in language order. With the eight-byte
`NSLIN001` header, the file is 98,312 bytes. The Rust inference crate sums
these rows without Burn. Keep the [source credits](../training-data/CREDITS.txt)
with any copies of the trained model.

The evaluator compares both models on the complete chat dataset. Each model
scores words and supplies votes to the shared chat rules. Timings exclude
training and loading.

See the [detector comparison](comparison.md) for Lingua and fastText results.
