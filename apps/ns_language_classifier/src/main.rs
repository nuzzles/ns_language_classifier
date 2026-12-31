// wasm-pack builds the library. Keep the CLI out of cross-target checks too.
#![cfg_attr(target_arch = "wasm32", no_main)]
#![cfg(not(target_arch = "wasm32"))]

mod cli;

use clap::Parser as _;
use classifier::predict;
use std::io::{self, BufRead, Write};

fn main() -> io::Result<()> {
    let args = cli::CliArgs::parse();
    let classify = |text: &str| {
        let Some(target) = args.target else {
            return predict(text);
        };
        let result = ns_language_classifier_n_gram::MODEL.predict(text);
        let mut json = serde_json::to_value(&result).unwrap();
        json["decision"] = serde_json::json!(result.decision(target));
        json.to_string()
    };
    let mut output = io::stdout().lock();
    if args.message.is_empty() {
        for line in io::stdin().lock().lines() {
            writeln!(output, "{}", classify(&line?))?;
        }
    } else {
        writeln!(output, "{}", classify(&args.message.join(" ")))?;
    }
    Ok(())
}
