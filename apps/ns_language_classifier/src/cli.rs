use clap::Parser;

/// Identify the language of a chat message and print the result as JSON.
#[derive(Debug, Parser)]
#[command(version)]
pub(super) struct CliArgs {
    /// Include the send decision for a learner of this language (en, fr or fa).
    #[arg(long, value_parser = parse_target)]
    pub(super) target: Option<ns_languages::Language>,

    /// Message to classify. Omit to read one message per line from stdin.
    #[arg(value_name = "MESSAGE")]
    pub(super) message: Vec<String>,
}

fn parse_target(value: &str) -> Result<ns_languages::Language, String> {
    ns_languages::LANGUAGES
        .into_iter()
        .find(|lang| lang.code() == value)
        .ok_or_else(|| "expected en, fr or fa".into())
}
