use clap::Parser;
use ns_language_classifier_ngram_train::{WEIGHTS, write_weights};
use std::path::PathBuf;

/// Train the n-gram classifier from the word lists in ns_languages.
#[derive(Debug, Parser)]
#[command(version)]
struct Args {
    /// Write Rust lookup tables here instead of updating the shared model.
    #[arg(short, long, default_value = WEIGHTS, hide_default_value = true)]
    output: PathBuf,
}

fn main() -> std::io::Result<()> {
    let args = Args::parse();
    write_weights(&args.output)?;
    println!("Model weights at {}", args.output.display());
    Ok(())
}
