// wasm-pack builds the library. Keep the CLI out of cross-target checks too.
#![cfg_attr(target_arch = "wasm32", no_main)]
#![cfg(not(target_arch = "wasm32"))]

mod cli;

use clap::Parser as _;
use ns_language_classifier_n_gram::MODEL;
use std::io::{self, BufRead, Write};

fn main() -> io::Result<()> {
    let args = cli::CliArgs::parse();
    let classify = |text: &str| -> io::Result<String> {
        let prediction = MODEL.predict(text);
        let mut json = serde_json::to_value(&prediction)?;
        if let Some(target) = args.target {
            json["decision"] = serde_json::json!(prediction.decision(target));
        }
        Ok(json.to_string())
    };
    let mut output = io::stdout().lock();
    if args.message.is_empty() {
        for line in io::stdin().lock().lines() {
            writeln!(output, "{}", classify(&line?)?)?;
        }
    } else {
        writeln!(output, "{}", classify(&args.message.join(" "))?)?;
    }
    Ok(())
}
