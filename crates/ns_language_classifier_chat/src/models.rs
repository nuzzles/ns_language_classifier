use ns_languages::{LANGUAGES, Language};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Ord, PartialOrd, Serialize, Deserialize)]
#[cfg_attr(target_arch = "wasm32", derive(tsify::Tsify))]
#[serde(tag = "kind", content = "value", rename_all = "snake_case")]
pub enum Label {
    Ambiguous(AmbiguousReason),
    Unintelligible(UnintelligibleReason),
    Transliteration(Language),
    Language(Language),
    Unknown(UnknownReason),
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Ord, PartialOrd, Serialize, Deserialize)]
#[cfg_attr(target_arch = "wasm32", derive(tsify::Tsify))]
#[serde(rename_all = "snake_case")]
pub enum AmbiguousReason {
    MixedText,
    AmbiguousText,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Ord, PartialOrd, Serialize, Deserialize)]
#[cfg_attr(target_arch = "wasm32", derive(tsify::Tsify))]
#[serde(rename_all = "snake_case")]
pub enum UnintelligibleReason {
    NonLinguistic,
    Shorthand,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Ord, PartialOrd, Serialize, Deserialize)]
#[cfg_attr(target_arch = "wasm32", derive(tsify::Tsify))]
#[serde(rename_all = "snake_case")]
pub enum UnknownReason {
    UnsupportedLanguage,
    UnknownLanguage,
}

/// What Netspeak should do before sending a message.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[cfg_attr(target_arch = "wasm32", derive(tsify::Tsify))]
#[serde(rename_all = "snake_case")]
pub enum Decision {
    Allow,
    Block,
    Review,
}

#[derive(Debug, Serialize)]
#[cfg_attr(target_arch = "wasm32", derive(tsify::Tsify))]
#[cfg_attr(target_arch = "wasm32", tsify(missing_as_null))]
pub struct Prediction {
    pub label: Label,
    #[serde(skip)]
    pub(crate) bin: usize,
    pub calibration: Option<crate::Calibration>,
    /// Number of word votes for each entry in [LANGUAGES].
    pub votes: [usize; LANGUAGES.len()],
    pub words: usize,
}
