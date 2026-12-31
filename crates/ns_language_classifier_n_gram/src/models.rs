//! Score words using the vocabulary and n-gram counts from the trainer.
use ns_languages::features::{grams, tokens};
use ns_languages::{LANGUAGES, Language};
use ns_ngram_weights::ArchivedWeights;
use serde::{Deserialize, Serialize};
#[cfg(not(target_arch = "wasm32"))]
use std::sync::LazyLock;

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

#[derive(Serialize)]
pub struct Trigram {
    pub text: String,
    pub counts: [u32; LANGUAGES.len()],
}

pub struct Model<'a> {
    pub(super) weights: &'a ArchivedWeights,
}

/// Native callers have the model built in. Browsers download it separately.
#[cfg(not(target_arch = "wasm32"))]
pub static MODEL: LazyLock<Model<'static>> = LazyLock::new(|| {
    Model::from_bytes(include_bytes!("../ngram.bin"))
        .expect("invalid n-gram weights, regenerate with pnpm train")
});

impl<'a> Model<'a> {
    /// Validate the archive once. Predictions borrow the original bytes.
    pub fn from_bytes(bytes: &'a [u8]) -> Result<Self, &'static str> {
        Ok(Self {
            weights: ArchivedWeights::read(bytes)?,
        })
    }

    /// Inspect interior trigrams, in reading order, using the actual training counts.
    pub fn trigrams(&self, text: &str, limit: usize) -> Vec<Trigram> {
        let mut result = Vec::new();
        for word in tokens(text) {
            grams(&word, |key, n| {
                if n == 3 && key[0] != '^' && key[2] != '$' && result.len() < limit {
                    result.push(Trigram {
                        text: key[..3].iter().collect(),
                        counts: self.weights.counts_for(key).unwrap_or_default(),
                    });
                }
            });
            if result.len() >= limit {
                break;
            }
        }
        result
    }

    /// For each fragment, split its weight among languages by training count.
    /// A longer match carries more information, so a four-gram earns three
    /// points, a trigram two, and a bigram one.
    pub(super) fn vote(&self, word: &str) -> Option<usize> {
        let seen = self.weights.languages_for(word);
        if let Some(matches) = seen {
            // A word shared by multiple vocabularies is weak evidence.
            if matches.iter().filter(|&&v| v).count() > 1 {
                return None;
            }
        } else if word.chars().count() < 4 {
            return None;
        }
        let mut scores = [0.; LANGUAGES.len()];
        let mut total = 0.;
        grams(word, |key, n| {
            let weight = (n - 1) as f32;
            total += weight;
            if let Some(counts) = self.weights.counts_for(key) {
                let sum = counts.iter().sum::<u32>() as f32;
                for (score, count) in scores.iter_mut().zip(counts) {
                    *score += weight * count as f32 / sum;
                }
            }
        });
        // Add a whole-word feature worth half as much as all the fragments.
        if let Some(matches) = seen {
            for (score, present) in scores.iter_mut().zip(matches) {
                if present {
                    *score += total * 0.5;
                }
            }
            total *= 1.5;
        }
        // Unseen grams still contribute to the denominator. Require both
        // sufficient coverage and a clear margin over the next language.
        const MIN_SCORE: f32 = 0.38;
        const MIN_MARGIN: f32 = 0.20;
        (0..scores.len()).find(|&i| {
            scores[i] >= total * MIN_SCORE
                && (0..scores.len()).all(|j| i == j || scores[i] - scores[j] >= total * MIN_MARGIN)
        })
    }
}
