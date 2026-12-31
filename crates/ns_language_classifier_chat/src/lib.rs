//! Turn word-level evidence into one Netspeak chat hint.
mod calibration;
mod context;
pub use context::ContextModel;
mod models;
#[cfg(target_arch = "wasm32")]
pub mod wasm;
pub use calibration::{Calibration, Detector};
pub use models::{
    AmbiguousReason, Decision, Label, Prediction, UnintelligibleReason, UnknownReason,
};
use ns_languages::{
    CONTRAST, LANGUAGES, Language, NEUTRAL, OVERLAP, ROMANIZED_PERSIAN, SHARED_TERMS, SHORTHAND,
    UNSUPPORTED_WORDS, features::tokens,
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

// The generated list is sorted and normalized offline. Borrow its strings
// so the first prediction doesn't have to tokenize thousands of words.
static CONTRAST_WORDS: LazyLock<Vec<&str>> = LazyLock::new(|| CONTRAST.lines().collect());
static OVERLAPPING_WORDS: LazyLock<Vec<&str>> = LazyLock::new(|| OVERLAP.lines().collect());
static SHARED: LazyLock<Vec<&str>> = LazyLock::new(|| SHARED_TERMS.lines().collect());
static ROMANIZED: LazyLock<BTreeSet<String>> =
    LazyLock::new(|| tokens(ROMANIZED_PERSIAN).collect());
static UNSUPPORTED: LazyLock<BTreeSet<String>> =
    LazyLock::new(|| tokens(UNSUPPORTED_WORDS).collect());

/// A closed set of languages can force even keyboard noise into a language.
/// Let short uncertain words abstain and keep unsupported scripts separate.
pub fn predict(detector: Detector, text: &str, score: impl Fn(&str) -> Vote) -> Prediction {
    predict_with_context(detector, text, None, score)
}

pub fn predict_with_context(
    detector: Detector,
    text: &str,
    model: Option<&ContextModel>,
    score: impl Fn(&str) -> Vote,
) -> Prediction {
    classify(
        detector,
        text,
        model,
        |word| ROMANIZED.contains(word),
        |word| {
            if CONTRAST_WORDS.binary_search(&word).is_ok() {
                return Vote::Unsupported;
            }
            if UNSUPPORTED.contains(word) {
                // These occur in both the unsupported list and supported vocabularies.
                return if matches!(word, "bin" | "tag" | "sera" | "السلام" | "کیف") {
                    Vote::Neutral
                } else {
                    Vote::Unsupported
                };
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
    detector: Detector,
    text: &str,
    model: Option<&ContextModel>,
    romanized_word: impl Fn(&str) -> bool,
    score: impl Fn(&str) -> Vote,
) -> Prediction {
    let mut context = context::Context::default();
    let mut votes = [0; LANGUAGES.len()];
    let mut words = 0;
    let mut shorthand = 0;
    let mut neutral = 0;
    let mut other = 0;
    let mut romanized = 0;
    let mut shared_romanized = 0;
    let mut anchors = [false; LANGUAGES.len()];
    let mut protected = [false; LANGUAGES.len()];
    let mut distinct_vote = false;
    let mut short_foreign = 0;
    for token in tokens(text) {
        words += 1;
        let token = collapse_emphasis(token);
        let word = token.as_str();
        if SHORTHAND.contains(&word) {
            shorthand += 1;
            continue;
        }
        let strong = model
            .map(|model| context.push(model, word))
            .unwrap_or_default();
        let length = word.chars().count();
        let transliterated = romanized_word(word);
        romanized += usize::from(transliterated);
        // Latin spellings like "man" (I) only support a transliteration
        // when another word independently points to Persian.
        shared_romanized += usize::from(
            !transliterated
                && matches!(
                    word,
                    "man" | "to" | "in" | "are" | "be" | "ba" | "ro" | "ke" | "az"
                ),
        );

        if transliterated
            || NEUTRAL.contains(&word)
            || SHARED.binary_search(&word).is_ok()
            || length == 1 && word.chars().all(|c| c.script() == Script::Latin)
        {
            neutral += 1;
        } else if keyboard_run(word) {
            // An unknown word still counts against coverage.
            continue;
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
                    let index = LANGUAGES.iter().position(|&item| item == lang).unwrap();
                    votes[index] += 1;
                    protected[index] |= strong[index];
                    anchors[index] |= ns_languages::distinctive_word(word, lang);
                    // Common words like "will" also occur in other languages.
                    // They need context before they can signal code-switching.
                    if length > 2 && OVERLAPPING_WORDS.binary_search(&word).is_err() {
                        distinct_vote = true;
                    }
                }
                Vote::Unsupported => {
                    other += 1;
                    short_foreign += usize::from(length <= 3);
                }
                Vote::Neutral => neutral += 1,
                Vote::Unknown if length <= 3 => neutral += 1,
                Vote::Unknown => {}
            }
        }
    }
    let romanized_evidence = romanized + shared_romanized;
    // A single language needs votes from at least half the words left
    // after ignoring shorthand and neutral words.
    let hits = votes.iter().sum::<usize>();
    let eligible = words - neutral - shorthand;
    // A short typo can match another language by accident. Require a
    // second signal when the rest of the message is well supported.
    if other == 1 && short_foreign == 1 && hits >= 2 {
        other = 0;
    }
    let winner = (0..votes.len()).max_by_key(|&i| votes[i]).unwrap();
    let evidence = model
        .map(|_| context.evidence(winner, votes[winner]))
        .unwrap_or_default();
    // A long sentence can contain an accidental English/French fragment
    // match. Preserve conflicting script, keyword and unsupported evidence.
    let ratio = if evidence.phrase { 3 } else { 6 };
    let dominant = votes[winner] >= 6
        && votes[winner] >= ratio * (hits - votes[winner])
        && votes[winner] * 2 >= eligible
        && other == 0
        && LANGUAGES.iter().enumerate().all(|(i, &lang)| {
            i == winner
                || votes[i] == 0
                || (!anchors[i]
                    && !protected[i]
                    && lang != Language::Persian
                    && LANGUAGES[winner] != Language::Persian)
        });
    let label = if words == 0 {
        Label::Unintelligible(UnintelligibleReason::NonLinguistic)
    } else if shorthand == words {
        Label::Unintelligible(UnintelligibleReason::Shorthand)
    } else if romanized > 0 && romanized_evidence >= 2 && romanized_evidence * 2 > words {
        Label::Transliteration(Language::Persian)
    } else if other > 0 && (!distinct_vote || other > hits) {
        Label::Unknown(UnknownReason::UnsupportedLanguage)
    } else if evidence.mixed && hits > 0 {
        Label::Ambiguous(AmbiguousReason::MixedText)
    } else if dominant {
        Label::Language(LANGUAGES[winner])
    } else if votes.iter().filter(|&&n| n > 0).count() > 1 || other > 0 {
        Label::Ambiguous(AmbiguousReason::MixedText)
    } else if hits > 0 && hits * 2 >= eligible {
        Label::Language(LANGUAGES[winner])
    } else if neutral + shorthand == words || hits > 0 {
        Label::Ambiguous(AmbiguousReason::AmbiguousText)
    } else {
        Label::Unknown(UnknownReason::UnknownLanguage)
    };
    let bin = evidence.bin(
        votes[winner],
        if model.is_some() {
            words - shorthand
        } else {
            words
        },
        anchors[winner],
    );
    Prediction {
        bin,
        calibration: match label {
            Label::Language(language) => Some(detector.calibration(language, bin)),
            _ => None,
        },
        label,
        votes,
        words,
    }
}

// A drawn-out ending like "heyyy" hides the familiar word "hey".
// Keep ordinary double letters, as in "cool" or "see".
fn collapse_emphasis(mut token: String) -> String {
    if let Some(last) = token.chars().next_back() {
        let base = token.trim_end_matches(last).len();
        if base > 0 && token.len() - base >= 3 * last.len_utf8() {
            token.truncate(base + last.len_utf8());
        }
    }
    token
}

// Long runs across a keyboard row can produce confident fragment scores.
fn keyboard_run(word: &str) -> bool {
    if word.len() < 5 || !word.is_ascii() {
        return false;
    }
    ["qwertyuiop", "asdfghjkl", "zxcvbnm"].iter().any(|row| {
        word.bytes().all(|c| row.as_bytes().contains(&c))
            && word
                .as_bytes()
                .windows(4)
                .any(|part| row.as_bytes().windows(4).any(|run| run == part))
    })
}
