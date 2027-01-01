use clap::Parser;
use std::path::PathBuf;

/// Fit a linear model on vocabulary and short messages.
#[derive(Parser)]
#[command(version)]
pub(super) struct CliArgs {
    /// Destination for the learned coefficient matrix.
    #[arg(
        short,
        long,
        default_value = "crates/ns_language_classifier_linear/linear.bin"
    )]
    pub(super) output: PathBuf,
}
