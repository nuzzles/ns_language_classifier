use clap::Parser;
use std::path::PathBuf;

/// Evaluate the chat classifier and optionally compare language detectors.
#[derive(Parser)]
#[command(version)]
pub struct Args {
    /// JSON dataset. Defaults to the development set.
    #[arg(conflicts_with = "holdout")]
    pub path: Option<PathBuf>,

    /// Use the independent synthetic chat set.
    #[arg(long)]
    pub holdout: bool,

    /// Compare the count model with a Burn-trained coefficient file.
    #[arg(long)]
    pub linear: Option<PathBuf>,
}
