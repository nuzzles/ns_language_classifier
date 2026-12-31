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

### Browser demo

The React demo in `apps/ns-language-classifier-demo` uses the local npm package
`@nuzzles/ns-language-classifier-wasm`. Cargo counts the n-grams at build time and
embeds the same tables in the CLI and WebAssembly. Messages stay in your browser.

With Node.js 22.22+ and pnpm installed, run these commands from the repository root.

```sh
rustup target add wasm32-unknown-unknown
cargo install --locked wasm-pack
pnpm install --frozen-lockfile
pnpm dev:demo
```

Open [the demo](http://127.0.0.1:8137/). Vite reloads React edits automatically.
Run `pnpm build:wasm` after changing Rust or the training data.

- `pnpm check` checks TypeScript and compares WASM predictions with the Rust CLI.
- `pnpm build:demo` builds the production site.
- `pnpm pack:wasm` creates a release npm tarball in the repository root.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for contribution guidelines.

## License

Licensed under either of

- Apache License, Version 2.0 ([LICENSE-APACHE](LICENSE-APACHE))
- MIT license ([LICENSE-MIT](LICENSE-MIT))

at your option.
