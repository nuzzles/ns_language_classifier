//! Supported languages and the data shared by the classifiers.
pub mod features;

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Ord, PartialOrd, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Language {
    English,
    French,
    Persian,
}

/// Stable order for training counts and prediction votes.
pub const LANGUAGES: [Language; 3] = [Language::English, Language::French, Language::Persian];

impl Language {
    /// Each language has a small chat vocabulary. All three also
    /// have a list of common words extracted by scripts/vocabulary.py.
    pub fn training_data(self) -> &'static str {
        match self {
            Self::English => concat!(
                include_str!("../../../training-data/eng.txt"),
                "\n",
                include_str!("../../../training-data/chat_en.txt")
            ),
            Self::French => concat!(
                include_str!("../../../training-data/fra.txt"),
                "\n",
                include_str!("../../../training-data/chat_fr.txt")
            ),
            Self::Persian => concat!(
                include_str!("../../../training-data/pes.txt"),
                "\n",
                include_str!("../../../training-data/chat_fa.txt")
            ),
        }
    }
}

pub const UNSUPPORTED_WORDS: &str = include_str!("../../../training-data/unsupported.txt");
pub const ROMANIZED_PERSIAN: &str = include_str!("../../../training-data/romanized_fa.txt");

pub const SHORTHAND: &[&str] = &[
    "gg", "wp", "gl", "hf", "glhf", "ggwp", "brb", "afk", "lol", "lmao", "rofl", "ez", "ty", "np",
    "omg", "wtf", "xd", "mdr",
];
pub const NEUTRAL: &[&str] = &[
    "ok", "okay", "k", "cool", "super", "ah", "haha", "hmm", "tom", "mary", "paris",
];

impl Language {
    pub fn code(self) -> &'static str {
        match self {
            Self::English => "en",
            Self::French => "fr",
            Self::Persian => "fa",
        }
    }
}
