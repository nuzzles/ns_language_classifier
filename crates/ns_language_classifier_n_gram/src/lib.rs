//! Score each word from the count archive and apply the shared chat policy.
mod models;

#[cfg(not(target_arch = "wasm32"))]
pub use models::MODEL;
pub use models::{Model, Trigram};
pub use ns_language_classifier_chat::{
    AmbiguousReason, Decision, Label, Prediction, UnintelligibleReason, UnknownReason,
};
use ns_language_classifier_chat::{Detector, Vote, classify};
use ns_languages::LANGUAGES;

impl Model<'_> {
    pub fn predict(&self, text: &str) -> Prediction {
        classify(
            Detector::Ngram,
            text,
            Some(&self.context),
            |word| self.weights.is_romanized(word),
            |word| {
                // A unique dictionary match is stronger (and much cheaper)
                // than guessing from fragments. Shared words abstain.
                let seen = self.weights.languages_for(word);
                if self.weights.is_unsupported(word) {
                    return if seen.is_some() {
                        Vote::Neutral
                    } else {
                        Vote::Unsupported
                    };
                }
                if let Some(matches) = seen {
                    let mut langs = LANGUAGES.into_iter().zip(matches).filter(|&(_, yes)| yes);
                    return match (langs.next(), langs.next()) {
                        (Some((lang, _)), None) => Vote::Language(lang),
                        _ => Vote::Neutral,
                    };
                }
                self.vote(word)
                    .map_or(Vote::Unknown, |i| Vote::Language(LANGUAGES[i]))
            },
        )
    }
}
