//! Fit a character n-gram model and score one word at a time.
use super::tokens;
use ns_languages::{LANGUAGES, Language, ROMANIZED_PERSIAN, UNSUPPORTED_WORDS};
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};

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
    vocabulary: HashMap<String, [bool; LANGUAGES.len()]>,
    counts: HashMap<[char; 4], [u32; LANGUAGES.len()]>,
    pub(super) unsupported: HashSet<String>,
    pub(super) romanized: HashSet<String>,
}

// Slide a window across the word. For "hi", the markers make "^h" and
// "i$" distinct from "hi" in the middle. Pad shorter keys with zeroes.
fn grams(word: &str, mut visit: impl FnMut([char; 4], usize)) {
    let mut window = ['\0'; 4];
    for (i, c) in std::iter::once('^')
        .chain(word.chars())
        .chain(['$'])
        .enumerate()
    {
        window.rotate_left(1);
        window[3] = c;
        for n in 2..=4.min(i + 1) {
            let mut key = ['\0'; 4];
            key[..n].copy_from_slice(&window[4 - n..]);
            visit(key, n);
        }
    }
}

impl Model {
    /// Fit once per process, browser tab or Lambda execution environment.
    pub fn train() -> Self {
        let mut model = Self {
            unsupported: tokens(UNSUPPORTED_WORDS).collect(),
            romanized: tokens(ROMANIZED_PERSIAN).collect(),
            vocabulary: HashMap::new(),
            counts: HashMap::new(),
        };
        // The chat and general word lists can overlap. Count each distinct
        // word once per language, even if it appears in both lists.
        for (lang, language) in LANGUAGES.iter().enumerate() {
            for word in tokens(language.training_data()) {
                let seen = &mut model.vocabulary.entry(word.clone()).or_default()[lang];
                if !*seen {
                    *seen = true;
                    grams(&word, |key, _| {
                        model.counts.entry(key).or_default()[lang] += 1
                    });
                }
            }
        }
        model
    }

    /// Inspect interior trigrams, in reading order, using the actual training counts.
    pub fn trigrams(&self, text: &str, limit: usize) -> Vec<Trigram> {
        let mut result = Vec::new();
        for word in tokens(text) {
            grams(&word, |key, n| {
                if n == 3 && key[0] != '^' && key[2] != '$' && result.len() < limit {
                    result.push(Trigram {
                        text: key[..3].iter().collect(),
                        counts: self.counts.get(&key).copied().unwrap_or_default(),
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
        self.vocabulary.contains_key(word)
    }

    /// For each fragment, split its weight among languages by training count.
    /// A longer match carries more information, so a four-gram earns three
    /// points, a trigram two, and a bigram one.
    pub(super) fn vote(&self, word: &str) -> Option<usize> {
        let seen = self.vocabulary.get(word);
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
            if let Some(counts) = self.counts.get(&key) {
                let sum = counts.iter().sum::<u32>() as f32;
                for (score, count) in scores.iter_mut().zip(counts) {
                    *score += weight * *count as f32 / sum;
                }
            }
        });
        // Add a whole-word feature worth half as much as all the fragments.
        if let Some(matches) = seen {
            for (score, &present) in scores.iter_mut().zip(matches) {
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
