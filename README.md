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
the word lists in `crates/ns_languages/data`, regenerate them with the trainer.

```sh
cargo run --locked -p ns_language_classifier_ngram_train
```

The trainer counts sequences of two to four characters in each language.
For example, if `bon` occurs twice as often in French as in English and never
in Persian, French gets two thirds of that trigram's score.

The trainer saves the vocabulary and counts in
`crates/ns_language_classifier_n_gram/ngram.bin`. Commit it with the word lists.
Rust embeds the file with `include_bytes!`. On first use, `rkyv` validates the
tables so the classifier can search them directly in memory.

### Browser playground

The React playground in `apps/ns-language-classifier-playground` uses the local npm package
`@nuzzles/ns-language-classifier-wasm`. The packaging script in `scripts/package.rs`
runs the trainer, then builds the classifier library with `wasm-pack`.
Messages stay in your browser.

With Node.js 22.22+ and pnpm installed, run these commands from the repository root.

```sh
rustup target add wasm32-unknown-unknown
cargo install --locked wasm-pack
pnpm install --frozen-lockfile
pnpm dev:playground
```

Open [the playground](http://127.0.0.1:8137/). Vite reloads React edits automatically.
Run `pnpm build:wasm` after changing Rust or the training data.

- `pnpm check` checks TypeScript and compares WASM predictions with the Rust CLI.
- `pnpm build:playground` builds the production site.
- `pnpm pack:wasm` creates a release npm tarball in the repository root.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for contribution guidelines.

## License

Licensed under either of

- Apache License, Version 2.0 ([LICENSE-APACHE](LICENSE-APACHE))
- MIT license ([LICENSE-MIT](LICENSE-MIT))

at your option.
