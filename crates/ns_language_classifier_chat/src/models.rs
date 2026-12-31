use ns_languages::{LANGUAGES, Language};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Ord, PartialOrd, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Label {
    Mixed,
    Ambiguous,
    NonLinguistic,
    Shorthand,
    PossibleTransliteration,
    Unsupported,
    Unknown,
    // Keep the same flat JSON labels as the non-language cases.
    #[serde(untagged)]
    Language(Language),
}

#[derive(Debug, Serialize)]
pub struct Prediction {
    pub label: Label,
    /// Number of word votes for each entry in [LANGUAGES].
    pub votes: [usize; LANGUAGES.len()],
    pub words: usize,
}

impl Prediction {
    pub fn json(&self) -> String {
        serde_json::to_string(self).expect("chat predictions are JSON serializable")
    }
}
