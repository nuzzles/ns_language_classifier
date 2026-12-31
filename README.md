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

Install [Trunk](https://trunkrs.dev/) and the WebAssembly target, then start the demo.
Messages stay in your browser.

```sh
rustup target add wasm32-unknown-unknown
cargo install --locked trunk
cd apps/ns_language_classifier_demo
trunk serve --locked --release --open
```

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for contribution guidelines.

## License

Licensed under either of

- Apache License, Version 2.0 ([LICENSE-APACHE](LICENSE-APACHE))
- MIT license ([LICENSE-MIT](LICENSE-MIT))

at your option.
