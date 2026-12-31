mod cli;

use clap::Parser as _;
use ns_language_classifier_ngram_train::write_weights;

fn main() -> std::io::Result<()> {
    let args = cli::CliArgs::parse();
    write_weights(&args.output)?;
    println!("Model weights at {}", args.output.display());
    Ok(())
}
