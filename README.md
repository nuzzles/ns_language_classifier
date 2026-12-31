# ns_language_classifier

[![License](https://img.shields.io/badge/license-MIT%20OR%20Apache--2.0-blue.svg)](#license)

A Rust experiment in identifying the language of short chat messages for Netspeak.
It supports English, French and Persian, with hints for mixed or ambiguous messages.

[Roadmap](ROADMAP.md)

## Development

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

The playground uses the local `ns-language-classifier` npm package.
`scripts/package-ns-language-classifier.sh` runs the trainer, builds WASM with
`wasm-pack` and puts the weights beside it. Messages stay in your browser.

With Node.js 22.22+ and pnpm installed, run these commands from the repository root.

```sh
rustup target add wasm32-unknown-unknown
cargo install --locked wasm-pack
pnpm install --frozen-lockfile
pnpm dev:playground
```

Open [the playground](http://127.0.0.1:8137/). Vite reloads React edits automatically.
The playground uses release WASM for timing. Run `pnpm build:wasm --release`
after editing Rust, the package or the training data.

- `pnpm check` checks TypeScript and compares WASM predictions with the Rust CLI.
- `pnpm build:playground` builds the production site.
- `pnpm pack:wasm` creates a release npm tarball in the repository root.

### Using the package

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
Both APIs accept optional `wasmUrl` and `weightsUrl` overrides. By default
they load `classifier_bg.wasm` and `ngram.bin` from the package in parallel.
Serve WASM as `application/wasm` for streaming compilation. Use one WASM URL
per page and a new weights URL when the vocabulary changes.

`classifier.timings.totalMs` measures wall time from the start of both requests
until the model is ready. The playground shows how long WASM compilation,
instantiation and weight validation take. Compilation can overlap the downloads.

The network table shows uncompressed sizes, time to first byte and transfer
time. MB/s uses the bytes received before decompression. For cross-origin
assets, set `Timing-Allow-Origin` to let the browser expose network timings.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for contribution guidelines.

## License

Licensed under either of

- Apache License, Version 2.0 ([LICENSE-APACHE](LICENSE-APACHE))
- MIT license ([LICENSE-MIT](LICENSE-MIT))

at your option.
