# ns_language_classifier

A Rust experiment in identifying the language of short chat messages for Netspeak.
It supports English, French and Persian. The same model powers a command-line tool,
an evaluator and a WebAssembly playground. It runs locally without API keys.

## Try it

Use stable Rust with the 2024 edition. From the repository root, run

```sh
cargo run --locked --release -- "Je suis very tired"
printf '%s\n' 'Bonjour' 'سلام خوبی؟' 'gg wp' | cargo run --locked --release
cargo run --locked --release -p ns_language_classifier_eval
```

The first command returns `{"label":"mixed","votes":[2,2,0],"words":4}`.
Votes count words pointing to English, French and Persian, in that order.
Some words abstain. The counts are uncalibrated and should never block a message.

### Live playground

Install the WebAssembly target and [Trunk](https://trunkrs.dev/) once, then start the local server.

```sh
rustup target add wasm32-unknown-unknown
cargo install --locked trunk
cd apps/ns_language_classifier_demo
trunk serve --locked --release --address 127.0.0.1 --port 8137 --open
```

Open [the playground](http://127.0.0.1:8137/). Try typing `bonjou`, then add the final
`r`. Select `jou` to see how strongly it favors French. Clear the box and try `gg wp`
or `salam khoobi`. Drafts stay in the tab. The time shown covers the local prediction
and JSON transfer, excluding page load, model setup and rendering.

## How the baseline learns

An **n-gram** is a window of *n* consecutive characters. Sliding a window of three
over `bonjour` gives `bon`, `onj`, `njo`, `jou` and `our`. Each step moves one
character, so even a partial word can keep useful evidence.

1. **Count.** [Model::train](crates/ns_language_model/src/lib.rs) builds a table once
   from the [bundled vocabularies](crates/ns_language_model/data/README.md). Each
   distinct word contributes its two-, three- and four-character sequences. Boundary
   markers let the model distinguish a prefix like `^bo` from `bo` inside a word.
2. **Score.** In this snapshot, `jou` occurs 20 times in French and 3 times in English.
   French gets 20/23 of that fragment's weight. The weights for lengths 2, 3 and 4
   are 1, 2 and 3. Unseen fragments contribute zero points but still count toward the
   available total. A unique whole-word match adds half the total fragment weight.
3. **Vote.** A word needs at least 38% of available points and a 20 percentage point
   lead to vote. Shared vocabulary and very short unfamiliar words abstain. These
   cutoffs are experimental. The playground shows up to 16 interior trigrams, one
   part of the evidence.
4. **Combine.** The model looks for agreement across words. Separate chat rules
   handle scripts, common abbreviations and likely romanized Persian.

| Label | Example | Interpretation |
| --- | --- | --- |
| `english`, `french`, `persian` | Hello / Bonjour / سلام | Evidence favors one supported language |
| `mixed` | Je suis very tired | Words point to different languages |
| `ambiguous` | ok | Familiar or short text with weak evidence |
| `non_linguistic` | 😂 123 | No words left after filtering mentions and links |
| `shorthand` | gg wp | Only recognized chat abbreviations |
| `possible_transliteration` | salam khoobi | Multiple cues for Persian written in Latin letters |
| `unsupported` | Hola amigo | A recognized foreign script or vocabulary cue |
| `unknown` | zqxwvv | Unrecognized text without enough evidence |

## Evaluation

[The evaluator](apps/ns_language_classifier_eval) reports individual mistakes,
precision, recall and F1 per label, accuracy by character count, direct
wrong-language predictions on monolingual input, setup time and warm p50/p95
latency. Pass a JSON file after `--` to substitute your own labeled examples
in the format of [cases.json](apps/ns_language_classifier_eval/cases.json).
The evaluator prints misclassified messages, so use public or synthetic examples.

The 92 hand-written examples are a development set used for tuning. Persian has
far fewer training words, and a few shared words can look like code-switching.
Names, unsupported languages and informal spellings remain difficult. A direct
wrong-language count excludes abstentions and is distinct from a product rejection
rate. See the [roadmap](ROADMAP.md) for independent testing and deployment criteria.

## Checks

```sh
cargo fmt --all --check
cargo clippy --workspace --locked --all-targets -- -D warnings
cargo test --workspace --locked
cargo build --release --locked -p ns_language_classifier_demo --target wasm32-unknown-unknown
```
