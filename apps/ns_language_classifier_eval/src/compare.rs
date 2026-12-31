//! Compare the task shared by all detectors, independent of chat-only labels.
use crate::cli::Args;
use ns_language_classifier_linear::LinearModel;
use ns_language_classifier_n_gram::{Label, MODEL};
use ns_languages::{LANGUAGES, Language};
use std::{collections::BTreeMap, hint::black_box, time::Instant};

pub fn compare(
    args: &Args,
    cases: &BTreeMap<Label, Vec<String>>,
) -> Result<(), Box<dyn std::error::Error>> {
    let Some(path) = &args.linear else {
        return Ok(());
    };
    let linear = LinearModel::decode(&std::fs::read(path)?)?;
    let mut messages = Vec::new();
    for lang in LANGUAGES {
        if let Some(texts) = cases.get(&Label::Language(lang)) {
            messages.extend(texts.iter().map(|text| (lang, text.as_str())));
        }
    }
    if messages.is_empty() {
        return Err("comparison requires single-language examples".into());
    }
    println!("\nSingle-language comparison (correct / expected)");
    println!(
        "{:<16} {:>8} {:>8} {:>8} {:>9} {:>10} {:>10}",
        "Model", "English", "French", "Persian", "Total", "Warm p50", "Warm p95"
    );
    report("Counts", &messages, |text| {
        match MODEL.predict(text).label {
            Label::Language(lang) => Some(lang),
            _ => None,
        }
    });
    report("Burn linear", &messages, |text| linear.predict(text));
    Ok(())
}

fn report(name: &str, messages: &[(Language, &str)], predict: impl Fn(&str) -> Option<Language>) {
    let mut hits = [0; LANGUAGES.len()];
    let mut totals = [0; LANGUAGES.len()];
    // Score and warm up once, before measuring steady-state latency.
    for &(expected, text) in messages {
        let i = LANGUAGES.iter().position(|&l| l == expected).unwrap();
        totals[i] += 1;
        hits[i] += usize::from(predict(text) == Some(expected));
    }
    let mut times = Vec::with_capacity(20 * messages.len());
    for _ in 0..20 {
        for &(_, text) in messages {
            let start = Instant::now();
            black_box(predict(black_box(text)));
            times.push(start.elapsed());
        }
    }
    times.sort_unstable();
    print!("{name:<16}");
    for (hit, n) in hits.iter().zip(totals) {
        print!(" {:>8}", format!("{hit}/{n}"));
    }
    println!(
        " {:>9} {:>10.2?} {:>10.2?}",
        format!("{}/{}", hits.iter().sum::<usize>(), messages.len()),
        times[times.len() / 2],
        times[times.len() * 95 / 100]
    );
}
