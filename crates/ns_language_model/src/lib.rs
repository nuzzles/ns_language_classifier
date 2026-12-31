//! A word-level voter backed by character profiles. No network or model runtime.
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
use unicode_normalization::{UnicodeNormalization, char::is_combining_mark};
use unicode_script::{Script, UnicodeScript};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Ord, PartialOrd, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Label {
    English,
    French,
    Persian,
    Mixed,
    Ambiguous,
    NonLinguistic,
    Shorthand,
    PossibleTransliteration,
    Unsupported,
    Unknown,
}

pub const LANGUAGES: [Label; 3] = [Label::English, Label::French, Label::Persian];

#[derive(Debug, Serialize)]
pub struct Prediction {
    pub label: Label,
    /// Strong word votes, in English, French, Persian order. Not probabilities.
    pub votes: [usize; 3],
    pub words: usize,
}

#[derive(Serialize)]
pub struct Trigram {
    pub text: String,
    pub counts: [u32; 3],
}

pub struct Model {
    vocabulary: HashMap<String, [bool; 3]>,
    counts: HashMap<[char; 4], [u32; 3]>,
    unsupported: HashSet<String>,
    romanized: HashSet<String>,
}

const SHORTHAND: &[&str] = &[
    "gg", "wp", "gl", "hf", "glhf", "ggwp", "brb", "afk", "lol", "lmao", "rofl", "ez", "ty", "np",
    "omg", "wtf", "xd", "mdr",
];
const NEUTRAL: &[&str] = &[
    "ok", "okay", "k", "cool", "super", "ah", "haha", "hmm", "tom", "mary", "paris",
];

fn tokens(input: &str) -> impl Iterator<Item = String> + '_ {
    input
        .split_whitespace()
        .filter(|part| {
            !["https://", "http://", "www.", "@"]
                .iter()
                .any(|prefix| part.starts_with(prefix))
        })
        .flat_map(|part| {
            part.split(|c: char| !c.is_alphabetic() && !is_combining_mark(c) && c != '\u{200c}')
        })
        .map(|word| {
            word.nfc()
                .flat_map(char::to_lowercase)
                .filter(|&c| c.is_alphabetic() && !is_combining_mark(c))
                .map(|c| match c {
                    'ي' => 'ی',
                    'ك' => 'ک',
                    _ => c,
                })
                .collect::<String>()
        })
        .filter(|word| !word.is_empty())
}

// Zero padding distinguishes bigrams from trigrams and four-grams.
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
            unsupported: tokens(include_str!("../data/unsupported.txt")).collect(),
            romanized: tokens(include_str!("../data/romanized_fa.txt")).collect(),
            vocabulary: HashMap::new(),
            counts: HashMap::new(),
        };
        let samples = [
            concat!(
                include_str!("../data/eng.txt"),
                "\n",
                include_str!("../data/chat_en.txt")
            ),
            concat!(
                include_str!("../data/fra.txt"),
                "\n",
                include_str!("../data/chat_fr.txt")
            ),
            include_str!("../data/chat_fa.txt"),
        ];
        for (lang, sample) in samples.iter().enumerate() {
            for word in tokens(sample) {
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

    fn vote(&self, word: &str) -> Option<usize> {
        let seen = self.vocabulary.get(word);
        if let Some(matches) = seen {
            // A word shared by multiple vocabularies is weak evidence.
            if matches.iter().filter(|&&v| v).count() > 1 {
                return None;
            }
        } else if word.chars().count() < 4 {
            return None;
        }
        let mut scores = [0.; 3];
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

    pub fn predict(&self, text: &str) -> Prediction {
        let mut votes = [0; 3];
        let mut words = 0;
        let mut shorthand = 0;
        let mut neutral = 0;
        let mut other = 0;
        let mut romanized = 0;
        let mut has_long_vote = false;
        for word in tokens(text) {
            words += 1;
            let w = word.as_str();
            if SHORTHAND.contains(&w) {
                shorthand += 1;
                continue;
            }
            if self.romanized.contains(w) {
                romanized += 1;
            }
            if NEUTRAL.contains(&w)
                || w.chars().count() == 1 && w.chars().all(|c| c.script() == Script::Latin)
            {
                neutral += 1;
            } else if self.unsupported.contains(w)
                || w.chars().any(|c| {
                    !matches!(
                        c.script(),
                        Script::Latin | Script::Arabic | Script::Common | Script::Inherited
                    )
                })
            {
                other += 1;
            } else if let Some(lang) = self.vote(w) {
                votes[lang] += 1;
                has_long_vote |= w.chars().count() > 2;
            } else if self.vocabulary.contains_key(w)
                || self.romanized.contains(w)
                || w.chars().count() <= 3
            {
                neutral += 1;
            }
        }
        let hits = votes.iter().sum::<usize>();
        let label = if words == 0 {
            Label::NonLinguistic
        } else if shorthand == words {
            Label::Shorthand
        } else if romanized >= 2 && romanized * 2 > words {
            Label::PossibleTransliteration
        } else if other > 0 && !has_long_vote {
            // A short overlap such as French "la" in Spanish is not code-switching.
            Label::Unsupported
        } else if votes.iter().filter(|&&n| n > 0).count() > 1 || other > 0 {
            Label::Mixed
        } else if hits > 0 && hits * 2 >= words - neutral - shorthand {
            LANGUAGES[votes.iter().position(|&v| v > 0).unwrap()]
        } else if neutral + shorthand == words || hits > 0 {
            Label::Ambiguous
        } else {
            Label::Unknown
        };
        Prediction {
            label,
            votes,
            words,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::LazyLock;
    static MODEL: LazyLock<Model> = LazyLock::new(Model::train);

    #[test]
    fn chat_contract() {
        use Label::*;
        for (text, expected) in [
            ("Bonjour, comment ça va ?", French),
            ("Je suis très fatigue", French),
            ("Hello, how are you?", English),
            ("سلام خوبی؟", Persian),
            ("Je suis very tired", Mixed),
            ("Hola amigo", Unsupported),
            ("東京", Unsupported),
            ("GG wp!", Shorthand),
            ("ok", Ambiguous),
            ("salam", Ambiguous),
            ("salam khoobi", PossibleTransliteration),
            ("😂😂", NonLinguistic),
            ("12345", NonLinguistic),
            ("", NonLinguistic),
            ("zqxwvv", Unknown),
        ] {
            assert_eq!(MODEL.predict(text).label, expected, "{text:?}");
        }
    }

    #[test]
    fn predicts_from_grams_without_a_whole_word_match() {
        assert!(!MODEL.vocabulary.contains_key("bonjou"));
        assert_eq!(MODEL.predict("bonjou").label, Label::French);
        assert_eq!(MODEL.predict("Je suis very tired").votes, [2, 2, 0]);
    }

    #[test]
    fn word_boundaries_and_unicode() {
        let mut found = Vec::new();
        grams("ça", |key, n| {
            found.push(key[..n].iter().collect::<String>())
        });
        assert_eq!(found, ["^ç", "ça", "^ça", "a$", "ça$", "^ça$"]);
        let words: Vec<_> = tokens("C\u{327}A خُوبي @hello https://example.com می‌رم").collect();
        assert_eq!(words, ["ça", "خوبی", "میرم"]);
    }

    #[test]
    fn inspector_uses_interior_training_counts() {
        let fragments = MODEL.trigrams("Bonjour", 5);
        assert_eq!(
            fragments
                .iter()
                .map(|g| g.text.as_str())
                .collect::<Vec<_>>(),
            ["bon", "onj", "njo", "jou", "our"]
        );
        assert!(fragments[3].counts[1] > fragments[3].counts[0]);
        assert_eq!(MODEL.trigrams("سلام", 1).len(), 1);
        assert!(MODEL.trigrams("ok gg", 8).is_empty());
    }

    #[test]
    fn short_overlap_is_insufficient_for_a_mixed_hint() {
        assert_eq!(MODEL.predict("Wie geht es dir?").label, Label::Unsupported);
        assert_eq!(MODEL.predict("Hello こんにちは").label, Label::Mixed);
        assert_eq!(MODEL.predict("gg hello @user").label, Label::English);
    }
}
