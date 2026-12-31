// The evaluator uses the native CLI's embedded model.
#![cfg_attr(target_arch = "wasm32", no_main)]
#![cfg(not(target_arch = "wasm32"))]

mod cli;
mod compare;

use clap::Parser;
use ns_language_classifier_n_gram::Label;
use std::collections::BTreeMap;

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let args = cli::Args::parse();
    let input = match &args.path {
        Some(path) => std::fs::read_to_string(path)?,
        None if args.holdout => include_str!("../holdout.json").to_owned(),
        None => include_str!("../cases.json").to_owned(),
    };
    // Both evaluators use the same mapping so the original datasets stay frozen.
    let labels: BTreeMap<String, Label> = serde_json::from_str(include_str!("../labels.json"))?;
    let groups: BTreeMap<String, Vec<String>> = serde_json::from_str(&input)?;
    let mut cases = compare::Cases::new();
    for (name, messages) in groups {
        let label = labels
            .get(&name)
            .ok_or_else(|| format!("unknown label: {name}"))?;
        cases.insert(*label, messages);
    }
    if cases.values().all(Vec::is_empty) {
        return Err("no evaluation examples".into());
    }
    compare::compare(&args, &cases)
}
