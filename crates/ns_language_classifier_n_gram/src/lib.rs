//! Score each word from the count archive and apply the shared chat policy.
mod models;

#[cfg(not(target_arch = "wasm32"))]
pub use models::MODEL;
pub use models::{Model, Trigram};
pub use ns_language_classifier_chat::{Label, Prediction};
use ns_language_classifier_chat::{Vote, classify};
use ns_languages::LANGUAGES;

impl Model<'_> {
    pub fn predict(&self, text: &str) -> Prediction {
        classify(
            text,
            |word| self.weights.is_romanized(word),
            |word| {
                if self.weights.is_unsupported(word) {
                    return if self.weights.languages_for(word).is_some() {
                        Vote::Neutral
                    } else {
                        Vote::Unsupported
                    };
                }
                match self.vote(word) {
                    Some(index) => Vote::Language(LANGUAGES[index]),
                    None if self.weights.languages_for(word).is_some() => Vote::Neutral,
                    None => Vote::Unknown,
                }
            },
        )
    }
}
