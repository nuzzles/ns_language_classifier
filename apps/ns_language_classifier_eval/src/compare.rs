//! Score every chat label, including cases where offering a language would be wrong.
use crate::cli::Args;
use ns_language_classifier_linear::LinearModel;
use ns_language_classifier_n_gram::{Label, MODEL, Prediction};
use std::{collections::BTreeMap, hint::black_box, time::Instant};

pub type Cases = BTreeMap<Label, Vec<String>>;

pub fn compare(args: &Args, cases: &Cases) -> Result<(), Box<dyn std::error::Error>> {
    #[cfg(feature = "references")]
    let references = args.references.as_deref();
    #[cfg(not(feature = "references"))]
    let references: Option<&std::path::Path> = None;
    if args.linear.is_none() && references.is_none() {
        return Ok(());
    }
    println!("\nNetspeak chat comparison · all labels");
    report("N-gram", cases, |text| MODEL.predict(text));
    if let Some(path) = &args.linear {
        let linear = LinearModel::decode(&std::fs::read(path)?)?;
        report("Burn linear", cases, |text| linear.predict_chat(text));
    }
    #[cfg(feature = "references")]
    if let Some(path) = references {
        crate::references::compare(path, cases)?;
    }
    Ok(())
}

pub(super) fn report(name: &str, cases: &Cases, predict: impl Fn(&str) -> Prediction) {
    let mut correct = 0;
    let mut offered = 0;
    let mut wrong = 0;
    let mut times = Vec::new();
    let mut total = 0;
    println!("\n{name}");
    for (&expected, texts) in cases {
        let mut hits = 0;
        for text in texts {
            let label = predict(text).label;
            hits += usize::from(label == expected);
            if matches!(label, Label::Language(_)) {
                offered += 1;
                wrong += usize::from(label != expected);
            }
        }
        println!("  {expected:?} {hits}/{}", texts.len());
        correct += hits;
        total += texts.len();
    }
    for _ in 0..20 {
        for text in cases.values().flatten() {
            let start = Instant::now();
            black_box(predict(black_box(text)));
            times.push(start.elapsed());
        }
    }
    times.sort_unstable();
    println!(
        "{name}: {correct}/{total} correct, {wrong} wrong language hints out of {offered} shown, warm p50 {:.2?}, p95 {:.2?}",
        times[times.len() / 2],
        times[times.len() * 95 / 100]
    );
}
