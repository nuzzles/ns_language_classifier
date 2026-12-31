//! Supported languages and the data shared by the classifiers.
mod data;
pub mod features;

pub use data::*;

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Ord, PartialOrd, Serialize, Deserialize)]
#[cfg_attr(target_arch = "wasm32", derive(tsify::Tsify))]
#[serde(rename_all = "snake_case")]
pub enum Language {
    English,
    French,
    Persian,
}

/// Stable order for training counts and prediction votes.
pub const LANGUAGES: [Language; 3] = [Language::English, Language::French, Language::Persian];

impl Language {
    pub fn code(self) -> &'static str {
        match self {
            Self::English => "en",
            Self::French => "fr",
            Self::Persian => "fa",
        }
    }
}
