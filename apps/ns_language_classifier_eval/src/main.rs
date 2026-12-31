// The evaluator uses the native CLI's embedded model.
#![cfg_attr(target_arch = "wasm32", no_main)]
#![cfg(not(target_arch = "wasm32"))]

use ns_language_classifier_n_gram::{Label, MODEL};
use std::{collections::BTreeMap, hint::black_box, time::Instant};

fn ratio(hits: usize, count: usize) -> f64 {
    hits as f64 / count.max(1) as f64
}

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let input = match std::env::args().nth(1) {
        Some(path) => std::fs::read_to_string(path)?,
        None => include_str!("../cases.json").to_owned(),
    };
    let cases: BTreeMap<Label, Vec<String>> = serde_json::from_str(&input)?;
    let mut matrix = BTreeMap::new();
    let mut lengths = [(0, 0); 3];
    let mut correct = 0;
    let mut mismatches = 0;
    let mut supported = 0;
    let mut examples = Vec::new();
    for (&expected, messages) in &cases {
        for text in messages {
            let predicted = MODEL.predict(text).label;
            *matrix.entry((expected, predicted)).or_insert(0) += 1;
            let bucket = match text.chars().count() {
                0..=4 => 0,
                5..=12 => 1,
                _ => 2,
            };
            lengths[bucket].1 += 1;
            if matches!(expected, Label::Language(_)) {
                supported += 1;
                mismatches +=
                    usize::from(predicted != expected && matches!(predicted, Label::Language(_)));
            }
            if predicted == expected {
                correct += 1;
                lengths[bucket].0 += 1;
            } else {
                println!("{expected:?} → {predicted:?}   {text:?}");
            }
            examples.push(text);
        }
    }
    if examples.is_empty() {
        return Err("no evaluation examples".into());
    }

    println!(
        "\n{:<26} {:>5} {:>9} {:>8} {:>8}",
        "Expected", "N", "Precision", "Recall", "F1"
    );
    for (&label, messages) in &cases {
        let tp = *matrix.get(&(label, label)).unwrap_or(&0);
        let predicted = matrix
            .iter()
            .filter(|((_, p), _)| *p == label)
            .map(|(_, n)| n)
            .sum();
        let n = messages.len();
        println!(
            "{:<26} {n:>5} {:>9.3} {:>8.3} {:>8.3}",
            format!("{label:?}"),
            ratio(tp, predicted),
            ratio(tp, n),
            ratio(2 * tp, n + predicted)
        );
    }
    println!(
        "\nCorrect: {correct}/{} ({:.1}%)",
        examples.len(),
        ratio(correct, examples.len()) * 100.
    );
    for (range, (hits, n)) in ["0–4", "5–12", "13+"].into_iter().zip(lengths) {
        println!("{range} characters: {hits}/{n}");
    }
    println!("Wrong supported language on monolingual input: {mismatches}/{supported}");
    let mut times = Vec::new();
    for _ in 0..100 {
        for text in &examples {
            let start = Instant::now();
            black_box(MODEL.predict(black_box(text)));
            times.push(start.elapsed());
        }
    }
    times.sort_unstable();
    println!(
        "Warm p50: {:.2?}   p95: {:.2?}",
        times[times.len() / 2],
        times[times.len() * 95 / 100]
    );
    Ok(())
}
