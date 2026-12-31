# Development

Run the classifier or evaluate it against the bundled examples.

```sh
cargo run --locked --release -- --target fr "Bonjour, comment ça va ?"
cargo run --locked --release -p ns_language_classifier_eval
```

Without a message, the CLI reads one message per line from standard input.
Pass `--target en`, `--target fr` or `--target fa` to add a send decision to
the JSON prediction. Omit the target to see the label, votes, word count and calibration alone.
The label is an object with `kind` and `value` fields.
Use `cargo run -- --help` for options.

### Training

The CLI, evaluator and browser use the same checked-in weights. After editing
the [curated vocabulary](../training-data/README.md), refresh any affected
[generated data](../training-data/README.md#regenerate-the-data) and rebuild the weights.

```sh
cargo run --locked -p ns_language_classifier_ngram_train
```

The trainer counts sequences of two to four characters in each language.
For example, if `bon` occurs twice as often in French as in English and never
in Persian, French gets two thirds of that trigram's score.

The trainer saves the vocabulary and counts in
`crates/ns_language_classifier_n_gram/ngram.bin`. Commit it with the word lists.
The CLI and evaluator embed it with `include_bytes!`. The browser downloads it
separately. Both use `rkyv` to validate the count tables and search them in memory.
The NSGRAM02 archive also carries [the context model](../training-data/README.md#word-pairs-and-competing-spellings).
Deploy matching weights and WASM together and version their URLs when changing format.

### Browser bindings

`pnpm build:wasm` runs wasm-pack and builds the npm package. The package imports
its public prediction types from the generated declarations via `#classifier-types`.
Rust uses `tsify` with `wasm-bindgen` to preserve the Serde label shape and
nullable confidence fields. The browser receives plain objects. The package
reads `model.languages` from a temporary n-gram handle at build time so
menus can use the same vote order before the browser loads a model.

### Browser playground

The [playground](https://nuzzles.github.io/ns_language_classifier/) runs all five
modes on each message in the browser. Choose a message from Examples or type
your own. Open a prediction to see its word votes. N-gram also shows trigram
counts. Netspeak models include N-gram and Burn linear. External models include
Lingua and the two fastText modes, which share one download. Lingua embeds its
data in roughly 16 MB of uncompressed WASM.

[Comparison](https://nuzzles.github.io/ns_language_classifier/?comparison)
shows speed, startup and file sizes. Open a chart row for the timeline and
download details. Budgets apply per classifier. The playground caps messages at
280 Unicode code points, matching the public evaluation data. The limit per message is
one frame at 120 FPS (1000 / 120 ms, displayed as 8.33 ms). Comparison checks
the slowest prediction in ten warm passes over the selected set plus five
280-character probes. These extra inputs never affect Eval. The detail view
includes the mean and p95. Very short calls can fall below clock resolution.
The main-thread readout checks the combined peak of all five calls against
the same limit. Game logic and rendering share those 8.33 ms and are excluded
from the measurement. Load a single classifier ahead of play and profile
bursts on your slowest target device.
Move it to a persistent worker if those bursts interfere with rendering.

The compressed limit is 1,000,000 bytes for the WASM and weights together,
measured with Brotli quality 11 at build time. Actual HTTP encoding varies.
Comparison grades readings from green at zero through amber at the limit to
red at twice the limit. Icons use the exact value before rounding. Raw size
has no limit and uses a relative scale from smallest to largest.
The 100 ms startup check starts at each package's first request and excludes
its JavaScript import. Models load concurrently and can compete for bandwidth.
Cached files can load faster.

[Eval](https://nuzzles.github.io/ns_language_classifier/?evaluation) compares
the [send decisions](comparison.md#send-decisions) for the selected learning
language. Open a row for errors, precision, recall and F1 by action.
Changing the learning language reuses the same predictions.

### Evaluation data

Eval runs the 116 synthetic [game chat cases](../apps/ns_language_classifier_eval/challenge.json)
in the browser. Development (92) and regression (152) are for debugging.
The original `--holdout` flag selects the regression set. Custom JSON files
use the same [group names](../apps/ns_language_classifier_eval/labels.json)
with an array of messages for each label.

The larger public sets use native snapshots. See [how to interpret the
scores](comparison.md#chat-results) before comparing datasets. To regenerate
the confidence profile and snapshots from the repository root, use Python 3.10+,
Rust, curl and shasum.

```sh
python3 -B -m unittest discover -s scripts
./scripts/fit-confidence.sh
./scripts/benchmark-confidence.sh
pnpm dev:playground
```

The first script verifies the source archives, creates disjoint splits, trains
Burn and uses the existing N-gram weights. It fits the
[confidence tables](../crates/ns_language_classifier_chat/calibration.json)
using calibration and validation counts only. Regenerate N-gram weights first if
the vocabulary changed. Freeze the models and cutoffs before benchmarking.

The second script fetches bounded, checksum-verified subtitle samples and
evaluates all five modes. It refreshes the four
`*-counts.json` snapshots in `apps/ns_language_classifier_eval/` and writes
the challenge counts to `target/evaluation/`. The browser recalculates
actions from those snapshots for each learning language.
Rebuild WASM after changing Rust or calibration. Changing a model without
regenerating snapshots leaves the large reports out of date.

Source archives stay in `target/chat-sources/`. Extracted messages stay in
`target/evaluation/`. Keep both directories local. The browser receives
aggregate counts and synthetic examples only. To run a custom set locally,
use `cargo run --release -p ns_language_classifier_eval -- path/to/cases.json`.
Add `--counts target/counts.json` to suppress message text and export counts.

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
import { decide, useLanguageClassifier } from "ns-language-classifier";

function LanguageHint({ text }: { text: string }) {
  const state = useLanguageClassifier();
  if (state.status === "loading") return null;
  if (state.status === "error") return <button onClick={state.retry}>Retry</button>;
  const decision = decide(state.classifier.predictChat(text), "french");
  return <span>{decision === "block" ? "Please write in French." : decision}</span>;
}
```

Outside React, import `loadClassifier` from `ns-language-classifier/loader`.
Both APIs fetch the bundled WASM and `/ns-language-classifier/ngram.bin`
in parallel. Pass `weightsUrl` and `wasmUrl` to change the asset paths.
Serve WASM as `application/wasm` for streaming compilation.

Each detector accepts weights once per WASM instance. Calls with the same
URLs share one promise, including concurrent React mounts. Changing either
URL during or after a successful load rejects the call. A failed download
or invalid weights can be retried. To switch models, load the new URLs in
a fresh page or worker. Freeing a JS handle leaves the weights in WASM
until the instance is discarded. Both fastText modes share one model.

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

### Using a WASM handle directly

If your app manages downloads, import the [model’s constructor](comparison.md#browser-packages)
from its `/wasm` entry point. Initialize WASM and fetch the weights in parallel.
Construct one handle and reuse it for every message.

```ts
import init, { NetspeakClassifierNgram } from "ns-language-classifier/wasm";

const [, weights] = await Promise.all([
  init(),
  fetch("/ns-language-classifier/ngram.bin").then(async response => {
    if (!response.ok) throw new Error(`Weights download failed (${response.status})`);
    return new Uint8Array(await response.arrayBuffer());
  }),
]);

const model = new NetspeakClassifierNgram(weights);
const prediction = model.predict("Bonjour");
const votes = model.languages.map((language, i) => [language, prediction.votes[i]]);
const trigrams = model.trigrams("Bonjour", 4);
```

The direct constructor and the cached loader use the same WASM instance.
Choose one owner per model. When managing the handle yourself, call
`model.free()` once at shutdown. The React hook manages its shared handle
for the lifetime of the page.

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

Hashing puts fragments into 131,072 rows. Another 131,072 rows hold whole
words. Each word contributes its own row six times in addition to its fragment
scores. This helps with short words, which have few fragments. Collisions
share coefficients. The trainer uses f32 coefficients and rounds them to signed bytes for
distribution. The `NSLIN004` file holds an eight-byte header, the peak absolute
coefficient as a little-endian f32, 786,432 coefficients and 1,101,177 bytes
of context data. The loader restores each coefficient as `q / 127 × peak`.
The file is 1,887,621 bytes. Older weight files require regeneration.
The Rust inference crate sums these rows without Burn. Keep the [source credits](../training-data/CREDITS.txt)
with any copies of the trained model.

The evaluator compares both models on the complete chat dataset. Each model
scores words and supplies votes to the shared chat rules. Timings exclude
training and loading.

See the [detector comparison](comparison.md) for Lingua and fastText results.
