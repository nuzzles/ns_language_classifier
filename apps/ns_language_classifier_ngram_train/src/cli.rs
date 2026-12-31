use clap::Parser;
use ns_language_classifier_ngram_train::WEIGHTS;
use std::path::PathBuf;

/// Train the n-gram classifier from the word lists in training-data/.
#[derive(Debug, Parser)]
#[command(version)]
pub(super) struct CliArgs {
    /// Write the binary weights here instead of updating the shared model.
    #[arg(short, long, default_value = WEIGHTS, hide_default_value = true)]
    pub(super) output: PathBuf,
}
