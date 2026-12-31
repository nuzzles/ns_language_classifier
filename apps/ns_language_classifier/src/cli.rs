use clap::Parser;

/// Identify the language of a chat message and print the result as JSON.
#[derive(Debug, Parser)]
#[command(version)]
pub(super) struct CliArgs {
    /// Message to classify. Omit to read one message per line from stdin.
    #[arg(value_name = "MESSAGE")]
    pub(super) message: Vec<String>,
}
