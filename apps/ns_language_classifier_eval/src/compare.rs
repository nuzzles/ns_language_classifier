//! Evaluate the same message as if sent by learners of each supported language.
use crate::cli::Args;
use ns_language_classifier_linear::LinearModel;
use ns_language_classifier_n_gram::{Decision, Label, MODEL, Prediction};
use ns_languages::{LANGUAGES, Language};
use serde_json::{Value, json};
use std::{collections::BTreeMap, hint::black_box, time::Instant};

pub type Cases = BTreeMap<Label, Vec<String>>;

pub fn compare(args: &Args, cases: &Cases) -> Result<(), Box<dyn std::error::Error>> {
    let mut results = serde_json::Map::new();
    let mut run = |id: &str, predict: &dyn Fn(&str) -> Prediction| {
        let counts = report(id, cases, predict, args.counts.is_some());
        results.insert(id.to_owned(), counts);
    };
    run("classifier", &|text| MODEL.predict(text));
    if let Some(path) = &args.linear {
        let linear = LinearModel::decode(&std::fs::read(path)?)?;
        run("linear", &|text| linear.predict_chat(text));
    }
    #[cfg(feature = "references")]
    if let Some(path) = &args.references {
        use ns_language_classifier_fasttext::Detector as FastText;
        use ns_language_classifier_lingua::Detector as Lingua;
        let ft = FastText::load(&std::fs::read(path)?)?;
        let lingua = Lingua::default();
        run("lingua", &|text| lingua.predict_chat(text));
        run("fasttext", &|text| ft.predict_chat(text, false));
        run("restricted", &|text| ft.predict_chat(text, true));
    }
    if let Some(path) = &args.counts {
        std::fs::write(path, serde_json::to_string(&results)? + "\n")?;
    }
    Ok(())
}

// Ground truth comes from the dataset. Only predictions carry uncertainty.
fn expected_decision(label: Label, target: Language) -> Decision {
    match label {
        Label::Language(language) | Label::Transliteration(language) => {
            if language == target {
                Decision::Allow
            } else {
                Decision::Block
            }
        }
        Label::Unintelligible(_) => Decision::Allow,
        Label::Unknown(_) | Label::Ambiguous(_) => Decision::Review,
    }
}

#[derive(Default)]
struct Outcomes {
    correct: usize,
    local: usize,
    local_correct: usize,
    blocks: usize,
    false_blocks: usize,
    wrong_language_allowed: usize,
    skipped_reviews: usize,
    extra_reviews: usize,
}

impl Outcomes {
    fn record(&mut self, expected: Decision, actual: Decision) {
        use Decision::*;
        self.correct += usize::from(expected == actual);
        self.local += usize::from(actual != Review);
        self.local_correct += usize::from(expected == actual && actual != Review);
        self.blocks += usize::from(actual == Block);
        self.false_blocks += usize::from(actual == Block && expected != Block);
        self.wrong_language_allowed += usize::from(expected == Block && actual == Allow);
        self.skipped_reviews += usize::from(expected == Review && actual != Review);
        self.extra_reviews += usize::from(expected != Review && actual == Review);
    }
}

fn rate(n: usize, total: usize) -> String {
    if total == 0 {
        return "—".into();
    }
    format!("{n}/{total} ({:.2}%)", 100.0 * n as f64 / total as f64)
}

fn report(name: &str, cases: &Cases, predict: &dyn Fn(&str) -> Prediction, export: bool) -> Value {
    let mut outcomes = LANGUAGES.map(|_| Outcomes::default());
    let mut grouped = 0;
    let mut exact = 0;
    let mut total = 0;
    let mut counts = BTreeMap::new();
    println!("\n{name}");
    for (&expected, texts) in cases {
        for text in texts {
            let prediction = predict(text);
            let actual = prediction.label;
            total += 1;
            exact += usize::from(actual == expected);
            let mut correct = true;
            for (target, stats) in LANGUAGES.into_iter().zip(&mut outcomes) {
                let wanted = expected_decision(expected, target);
                let got = prediction.decision(target);
                stats.record(wanted, got);
                correct &= got == wanted;
            }
            grouped += usize::from(correct);
            if export {
                let length = match text.chars().count() {
                    0..=4 => 0,
                    5..=12 => 1,
                    _ => 2,
                };
                let key = (expected, actual, prediction.evidence_bin(), length);
                let row = counts
                    .entry(key)
                    .or_insert((prediction.calibration, 0usize));
                row.1 += 1;
            } else if !correct && total <= 250 {
                println!("  {expected:?} → {actual:?}   {text:?}");
            }
        }
    }
    println!(
        "Correct for every target: {} · Exact labels: {exact}/{total}",
        rate(grouped, total)
    );
    for (target, s) in LANGUAGES.into_iter().zip(outcomes) {
        println!(
            "  {target:?}: local accuracy {}, coverage {}, block precision {}, three-way {}, {} false blocks, {} wrong-language sends, {} reviews ({} extra), {} skipped reviews",
            rate(s.local_correct, s.local),
            rate(s.local, total),
            rate(s.blocks - s.false_blocks, s.blocks),
            rate(s.correct, total),
            s.false_blocks,
            s.wrong_language_allowed,
            total - s.local,
            s.extra_reviews,
            s.skipped_reviews
        );
    }
    if export {
        let rows = counts.into_iter().map(
            |((expected, predicted, bin, length), (calibration, count))| {
                json!({ "expected": expected, "predicted": predicted, "bin": bin,
                "length": length, "calibration": calibration, "count": count })
            },
        );
        return Value::Array(rows.collect());
    }
    let mut times = Vec::new();
    for _ in 0..20 {
        for text in cases.values().flatten() {
            let start = Instant::now();
            black_box(predict(black_box(text)));
            times.push(start.elapsed());
        }
    }
    times.sort_unstable();
    println!(
        "Warm p50 {:.2?}, p95 {:.2?}",
        times[times.len() / 2],
        times[times.len() * 95 / 100]
    );
    Value::Null
}
