use clap::Parser;
use std::path::PathBuf;

/// Fit a three-language linear classifier on the shared vocabulary.
#[derive(Parser)]
#[command(version)]
pub(super) struct CliArgs {
    /// Destination for the learned coefficient matrix.
    #[arg(short, long, default_value = "target/linear.bin")]
    pub(super) output: PathBuf,
}
