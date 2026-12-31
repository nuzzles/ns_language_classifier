//! Turn word-level evidence into one Netspeak chat hint.
mod models;
pub use models::{Label, Prediction};
use ns_languages::{
    LANGUAGES, Language, NEUTRAL, ROMANIZED_PERSIAN, SHORTHAND, UNSUPPORTED_WORDS, features::tokens,
};
use std::{collections::BTreeSet, sync::LazyLock};
use unicode_script::{Script, UnicodeScript};

/// A neutral word is ignored. An unknown word counts against coverage.
pub enum Vote {
    Language(Language),
    Neutral,
    Unsupported,
    Unknown,
}

// Lightweight detectors need only these two lists, never the count model.
static ROMANIZED: LazyLock<BTreeSet<String>> =
    LazyLock::new(|| tokens(ROMANIZED_PERSIAN).collect());
static UNSUPPORTED: LazyLock<BTreeSet<String>> =
    LazyLock::new(|| tokens(UNSUPPORTED_WORDS).collect());

/// A closed set of languages can force even keyboard noise into a language.
/// Let short uncertain words abstain and keep unsupported scripts separate.
pub fn predict(text: &str, score: impl Fn(&str) -> Vote) -> Prediction {
    classify(
        text,
        |word| ROMANIZED.contains(word),
        |word| {
            if UNSUPPORTED.contains(word) {
                // These occur in both the unsupported list and supported vocabularies.
                return if matches!(word, "bin" | "tag" | "sera" | "السلام" | "کیف") {
                    Vote::Neutral
                } else {
                    Vote::Unsupported
                };
            }
            if ROMANIZED.contains(word) {
                return Vote::Neutral;
            }
            if word.len() >= 4 && word.is_ascii() && !word.contains(['a', 'e', 'i', 'o', 'u', 'y'])
            {
                return Vote::Unknown;
            }
            score(word)
        },
    )
}

/// The count model supplies its own archived dictionaries and word scorer.
/// Every detector uses the same tokenization, vote accounting and label order.
pub fn classify(
    text: &str,
    romanized_word: impl Fn(&str) -> bool,
    score: impl Fn(&str) -> Vote,
) -> Prediction {
    let mut votes = [0; LANGUAGES.len()];
    let mut words = 0;
    let mut shorthand = 0;
    let mut neutral = 0;
    let mut other = 0;
    let mut romanized = 0;
    let mut has_long_vote = false;
    for token in tokens(text) {
        words += 1;
        let word = token.as_str();
        if SHORTHAND.contains(&word) {
            shorthand += 1;
            continue;
        }
        let length = word.chars().count();
        let transliterated = romanized_word(word);
        romanized += usize::from(transliterated);
        if NEUTRAL.contains(&word)
            || length == 1 && word.chars().all(|c| c.script() == Script::Latin)
        {
            neutral += 1;
        } else if word.chars().any(|c| {
            !matches!(
                c.script(),
                Script::Latin | Script::Arabic | Script::Common | Script::Inherited
            )
        }) {
            other += 1;
        } else {
            match score(word) {
                Vote::Language(lang) => {
                    votes[LANGUAGES.iter().position(|&item| item == lang).unwrap()] += 1;
                    has_long_vote |= length > 2;
                }
                Vote::Unsupported => other += 1,
                Vote::Neutral => neutral += 1,
                Vote::Unknown if length <= 3 || transliterated => neutral += 1,
                Vote::Unknown => {}
            }
        }
    }
    // A single language needs votes from at least half the words left
    // after ignoring shorthand and neutral words.
    let hits = votes.iter().sum::<usize>();
    let eligible = words - neutral - shorthand;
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
    } else if hits > 0 && hits * 2 >= eligible {
        Label::Language(LANGUAGES[votes.iter().position(|&v| v > 0).unwrap()])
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
