//! Score words using the vocabulary and n-gram counts from the trainer.
use ns_languages::features::{grams, tokens};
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

#[derive(Serialize)]
pub struct Trigram {
    pub text: String,
    pub counts: [u32; LANGUAGES.len()],
}

pub struct Model {
    vocabulary: &'static [(&'static str, [bool; LANGUAGES.len()])],
    counts: &'static [([char; 4], [u32; LANGUAGES.len()])],
    pub(super) unsupported: &'static [&'static str],
    pub(super) romanized: &'static [&'static str],
}

/// Ready to use without allocating or training at startup.
pub static MODEL: Model = include!("../weights.rs");

impl Model {
    fn counts_for(&self, key: [char; 4]) -> Option<[u32; LANGUAGES.len()]> {
        self.counts
            .binary_search_by_key(&key, |(gram, _)| *gram)
            .ok()
            .map(|i| self.counts[i].1)
    }

    fn languages_for(&self, word: &str) -> Option<[bool; LANGUAGES.len()]> {
        self.vocabulary
            .binary_search_by_key(&word, |(entry, _)| *entry)
            .ok()
            .map(|i| self.vocabulary[i].1)
    }

    /// Inspect interior trigrams, in reading order, using the actual training counts.
    pub fn trigrams(&self, text: &str, limit: usize) -> Vec<Trigram> {
        let mut result = Vec::new();
        for word in tokens(text) {
            grams(&word, |key, n| {
                if n == 3 && key[0] != '^' && key[2] != '$' && result.len() < limit {
                    result.push(Trigram {
                        text: key[..3].iter().collect(),
                        counts: self.counts_for(key).unwrap_or_default(),
                    });
                }
            });
            if result.len() >= limit {
                break;
            }
        }
        result
    }

    pub(super) fn knows(&self, word: &str) -> bool {
        self.languages_for(word).is_some()
    }

    /// For each fragment, split its weight among languages by training count.
    /// A longer match carries more information, so a four-gram earns three
    /// points, a trigram two, and a bigram one.
    pub(super) fn vote(&self, word: &str) -> Option<usize> {
        let seen = self.languages_for(word);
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
            if let Some(counts) = self.counts_for(key) {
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
