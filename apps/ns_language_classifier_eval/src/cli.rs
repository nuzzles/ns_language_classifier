use clap::Parser;
use std::path::PathBuf;

/// Evaluate the chat classifier and optionally compare language detectors.
#[derive(Parser)]
#[command(version)]
pub struct Args {
    /// JSON dataset. Defaults to the development set.
    #[arg(conflicts_with = "holdout")]
    pub path: Option<PathBuf>,

    /// Use the retired 152-message regression set.
    #[arg(long)]
    pub holdout: bool,

    /// Export grouped results without text for calibration and browser reports.
    #[arg(long)]
    pub counts: Option<PathBuf>,

    /// Compare the count model with a Burn-trained coefficient file.
    #[arg(long)]
    pub linear: Option<PathBuf>,

    /// Include three-language Lingua and fastText with a local lid.176.ftz file.
    #[cfg(feature = "references")]
    #[arg(long, value_name = "LID_176_FTZ")]
    pub references: Option<PathBuf>,
}
