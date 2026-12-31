# Language identification roadmap

Can a small local classifier reduce unnecessary AI work without interrupting
language learners? Compare four approaches using the same messages, hardware,
routing policy and quality criteria. Keep the simplest model that meets the goals.

## 1. Character n-grams

- [x] Fit a Rust baseline for English, French and Persian from bundled word lists.
- [x] Show live hints and training counts in a local WebAssembly demo.
- [x] Evaluate short messages, abstentions, shorthand, mixed language, unsupported
  text and possible transliteration. Report per-label metrics and warm latency.
- [ ] Expand licensed Persian coverage and add difficult examples from related
  languages, learner mistakes, names, incomplete drafts and code-switching.
- [ ] Split by source before generating variants. Remove near-duplicates across
  training, validation and test splits. Freeze a blind test set and keep the
  current development examples separate. Use no private chats without informed consent.
- [ ] Compare against fastText and Lingua. Measure coverage when abstaining,
  calibration, confusion matrices and how often hints change during typing.

## 2. Character CNN trained from scratch

- [ ] Train character embeddings and convolution filters with PyTorch. Inspect how
  learned features compare with manual n-gram weights on typos and short messages.
- [ ] Try quantization and verify that Rust inference matches Python predictions.
  Benchmark native and browser builds, including any inference runtime.

## 3. Small byte-level Transformer trained from scratch

- [ ] Train a compact UTF-8 byte model. Measure whether context improves mixed
  language, romanized Persian and ambiguous inputs enough to justify its cost.
- [ ] Compare model sizes and sequence lengths, including the cost of multibyte scripts.

## 4. Fine-tuned multilingual Transformer

- [ ] Choose a pretrained model with a compatible license and fine-tune it on the
  same training split. Record quality, size, cold start and memory trade-offs.
- [ ] If it improves hard cases, test distilling it into a smaller model.

## Before integrating with Netspeak

- [ ] Benchmark release builds on mobile browsers and CPU-only Graviton Lambda.
  Initial targets are under 5 MB for model data, 50 MB of model memory, 10 ms
  warm latency and 1% false rejection of valid target-language messages.
  Measure startup separately from warm predictions.
- [ ] Keep private draft hints local. Reclassify submitted messages on the server.
  Decide translation per destination language. Keep grammar checks separate and
  preserve required moderation. Never reject a message on uncertain evidence.
- [ ] Simulate routing against a direct LLM baseline. Count avoided translations
  separately from avoided requests when operations share a call. Report tokens
  saved per thousand messages, cost per million, end-to-end latency and mistakes.
- [ ] Integrate only after blind testing and the simulation show a benefit.
